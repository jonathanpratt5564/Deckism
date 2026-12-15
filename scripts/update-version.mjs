import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const CUTOFF = "2026-12-08T23:59:59-05:00";
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const versionPath = resolve(rootDir, "frontend", "version.json");

let current = 0;
try {
  const data = JSON.parse(readFileSync(versionPath, "utf8"));
  if (Number.isInteger(data?.commitsAfterDec8) && data.commitsAfterDec8 >= 0) {
    current = data.commitsAfterDec8;
  }
} catch {
  // Start from 0 if version.json does not exist yet.
}

let next = current + 1;
try {
  const isShallow = execSync("git rev-parse --is-shallow-repository", {
    cwd: rootDir,
    encoding: "utf8",
  }).trim();
  if (isShallow !== "true") {
    const count = Number(
      execSync(`git rev-list --count --after="${CUTOFF}" HEAD`, {
        cwd: rootDir,
        encoding: "utf8",
      }).trim(),
    );
    if (Number.isInteger(count) && count >= 0) {
      next = count + 1;
    }
  }
} catch {
  // Fall back to incrementing the stored counter when git metadata is unavailable.
}

writeFileSync(versionPath, `${JSON.stringify({ commitsAfterDec8: next }, null, 2)}\n`);
console.log(`Updated frontend/version.json -> v0.1.0${String(next).padStart(4, "0")}`);
