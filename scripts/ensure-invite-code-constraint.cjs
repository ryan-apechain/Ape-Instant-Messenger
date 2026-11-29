// Drizzle Kit prompts about truncating populated tables when adding UNIQUE,
// even with --force. Add this known constraint without deleting any rows.
const { Client } = require("pg");

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for post-merge setup");
  }
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
    statement_timeout: 15000,
  });
  try {
    await client.connect();
    await client.query(`
      DO $$
      BEGIN
        IF to_regclass('public.conversations') IS NOT NULL THEN
          LOCK TABLE public.conversations IN ACCESS EXCLUSIVE MODE;
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.conversations'::regclass
              AND conname = 'conversations_invite_code_unique'
          ) THEN
            -- An earlier migration created an equivalent partial unique index.
            -- PostgreSQL cannot attach a partial index to a UNIQUE constraint.
            -- Replace only that exact index, inside this atomic, locked block.
            IF to_regclass('public.conversations_invite_code_unique') IS NOT NULL THEN
              IF NOT EXISTS (
                SELECT 1
                FROM pg_index i
                WHERE i.indexrelid = 'public.conversations_invite_code_unique'::regclass
                  AND i.indrelid = 'public.conversations'::regclass
                  AND i.indisunique AND i.indisvalid
                  AND i.indnkeyatts = 1 AND i.indnatts = 1
                  AND pg_get_indexdef(i.indexrelid, 1, true) = 'invite_code'
                  AND pg_get_expr(i.indpred, i.indrelid) = '(invite_code IS NOT NULL)'
              ) THEN
                RAISE EXCEPTION 'Unexpected invite-code index definition';
              END IF;
              DROP INDEX public.conversations_invite_code_unique;
            END IF;
            ALTER TABLE public.conversations
              ADD CONSTRAINT conversations_invite_code_unique UNIQUE (invite_code);
          END IF;
        END IF;
      END $$;
    `);
    await client.query(`
      DO $$
      BEGIN
        IF to_regclass('public.conversation_token_gates') IS NOT NULL THEN
          IF EXISTS (
            SELECT 1 FROM pg_constraint c
            WHERE c.conrelid = 'public.conversation_token_gates'::regclass
              AND c.conname = 'conversation_token_gates_conversation_id_key'
              AND c.contype = 'u'
              AND c.conkey = ARRAY[(
                SELECT attnum FROM pg_attribute
                WHERE attrelid = c.conrelid AND attname = 'conversation_id'
              )]::smallint[]
          ) AND NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.conversation_token_gates'::regclass
              AND conname = 'conversation_token_gates_conversation_id_unique'
          ) THEN
            ALTER TABLE public.conversation_token_gates
              RENAME CONSTRAINT conversation_token_gates_conversation_id_key
              TO conversation_token_gates_conversation_id_unique;
          END IF;
        END IF;
      END $$;
    `);
    console.log("Conversation constraints verified; no rows deleted.");
  } catch (error) {
    console.error("Invite-code constraint setup failed; no rows were deleted.");
    // Avoid logging database error details that could contain invite codes.
    throw new Error(`Constraint setup failed (code ${error.code || "unknown"}).`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
