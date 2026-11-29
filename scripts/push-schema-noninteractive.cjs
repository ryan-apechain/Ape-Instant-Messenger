const { spawnSync } = require("node:child_process");

// EOF at a Drizzle prompt can exit with status 0 without applying the schema.
// Require its explicit completion message, not just a successful exit code.
const result = spawnSync("npm", ["run", "db:push"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
  timeout: 60000,
  maxBuffer: 10 * 1024 * 1024,
});
process.stdout.write(result.stdout || "");
process.stderr.write(result.stderr || "");
const output = `${result.stdout || ""}\n${result.stderr || ""}`
  .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");
if (
  result.error ||
  result.status !== 0 ||
  !/(?:No changes detected|Changes applied)/.test(output) ||
  /Do you want|Do you still want|How do you want/.test(output)
) {
  console.error("Schema sync did not finish unattended. Review the schema changes manually; automatic destructive approval is disabled.");
  process.exitCode = 1;
}
