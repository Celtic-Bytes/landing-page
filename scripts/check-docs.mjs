import { error, log } from "node:console";
import { readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(
  await readFile(resolve(root, "package.json"), "utf8"),
);
const failures = [];
let readme = "";

for (const name of ["README.md", "AGENTS.md"]) {
  const content = await readFile(resolve(root, name), "utf8");
  if (name === "README.md") readme = content;

  for (const match of content.matchAll(/\bnpm run ([\w:-]+)/g)) {
    if (!Object.hasOwn(manifest.scripts, match[1])) {
      failures.push(`${name}: undefined npm script "${match[1]}".`);
    }
  }

  for (const match of content.matchAll(/\[[^\]]+\]\(([^\s)]+)\)/g)) {
    const target = match[1];
    if (/^(?:[a-z][a-z\d+.-]*:|#)/i.test(target)) continue;
    const path = decodeURIComponent(target.split("#")[0]);
    try {
      await stat(resolve(root, path));
    } catch {
      failures.push(`${name}: missing local link target "${target}".`);
    }
  }
}

const documented = new Set(
  Array.from(readme.matchAll(/\bnpm run ([\w:-]+)/g), (match) => match[1]),
);
for (const name of Object.keys(manifest.scripts)) {
  if (!documented.has(name)) {
    failures.push(`README.md: missing documentation for "npm run ${name}".`);
  }
}

if (failures.length) {
  failures.forEach((failure) => error(failure));
  process.exitCode = 1;
} else {
  log("Documentation checks passed (npm commands and local link targets).");
}
