import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openApiV1 } from "../server/apiContract";

const dist = fileURLToPath(new URL("../packages/sdk-react/dist/", import.meta.url));
await mkdir(dist, { recursive: true });
await writeFile(dist + "openapi.json", JSON.stringify(openApiV1, null, 2) + "\n");
await copyFile(fileURLToPath(new URL("../docs/partner-integration.md", import.meta.url)), dist + "partner-guide.md");
