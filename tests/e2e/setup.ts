import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resetDatabase } from "./admin-user";
import { bunny } from "./helpers";
export default async function setup() {
  if (!existsSync("tests/fixtures/SAMPLE wide picture.jpg")) execFileSync("tools/make-samples.sh");
  await bunny({ holdEncoding: false, bytesPerSecond: 0 }); // an aborted run may have left these on
  await resetDatabase();
}
