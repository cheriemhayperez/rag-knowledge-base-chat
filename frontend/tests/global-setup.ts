import { spawnSync } from "node:child_process";
import path from "node:path";

export default function globalSetup(): void {
  const backendRoot = path.resolve(process.cwd(), "../backend");
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "tests/run-global-setup.mjs"],
    {
      cwd: backendRoot,
      env: process.env,
      encoding: "utf8",
      stdio: "inherit",
    },
  );

  if (result.status !== 0) {
    throw new Error(
      "Backend test database global setup failed. See backend/tests/README.md.",
    );
  }
}
