#!/usr/bin/env bash
# Sync Cursor rules and canonical skills to GitHub Copilot's native locations.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done
export MMS_SYNC_DRY_RUN="$DRY_RUN"

node - <<'SCRIPT'
const fs = require("node:fs");
const path = require("node:path");

const dryRun = process.env.MMS_SYNC_DRY_RUN === "1";
const cursorRules = ".cursor/rules";
const copilotInstructions = ".github/instructions";
const agentSkills = ".agent/skills";
const copilotSkills = ".github/skills";

const rules = fs.readdirSync(cursorRules).filter((file) => file.endsWith(".mdc")).sort();
const expectedInstructionFiles = new Set(rules.map((file) => `${file.slice(0, -4)}.instructions.md`));

if (fs.existsSync(copilotInstructions)) {
  for (const file of fs.readdirSync(copilotInstructions).filter((name) => name.endsWith(".instructions.md"))) {
    if (!expectedInstructionFiles.has(file)) {
      if (!dryRun) fs.unlinkSync(path.join(copilotInstructions, file));
      console.log(`${dryRun ? "would prune" : "pruned"} orphaned Copilot instruction: ${file}`);
    }
  }
}

for (const file of rules) {
  const source = fs.readFileSync(path.join(cursorRules, file), "utf8");
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error(`No frontmatter: ${file}`);
  const front = match[1];
  const alwaysApply = /^alwaysApply:\s*true\s*$/m.test(front);
  const globs = front.match(/^globs:\s*(.+)$/m)?.[1]?.trim();
  const applyTo = alwaysApply || !globs ? "**" : globs;
  const body = match[2]
    .replace(/^\s+/, "")
    .replace(/(?<!\.cursor\/rules\/)\b([a-z0-9-]+)\.mdc\b/g, "$1.md");
  const output = `---\napplyTo: ${JSON.stringify(applyTo)}\n---\n\n${body.trimEnd()}\n`;
  const destination = path.join(copilotInstructions, `${file.slice(0, -4)}.instructions.md`);
  if (!dryRun) {
    fs.mkdirSync(copilotInstructions, { recursive: true });
    fs.writeFileSync(destination, output);
  }
  console.log(`${dryRun ? "would sync" : "synced"} Copilot instruction ${path.basename(destination)}`);
}

const skills = fs
  .readdirSync(agentSkills, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const expectedSkills = new Set(skills);

if (fs.existsSync(copilotSkills)) {
  for (const entry of fs.readdirSync(copilotSkills, { withFileTypes: true })) {
    if (entry.isDirectory() && !expectedSkills.has(entry.name)) {
      if (!dryRun) fs.rmSync(path.join(copilotSkills, entry.name), { recursive: true, force: true });
      console.log(`${dryRun ? "would prune" : "pruned"} orphaned Copilot skill: ${entry.name}`);
    }
  }
}

if (!dryRun) fs.mkdirSync(copilotSkills, { recursive: true });
for (const skill of skills) {
  const source = path.join(agentSkills, skill);
  const destination = path.join(copilotSkills, skill);
  if (!dryRun) {
    fs.rmSync(destination, { recursive: true, force: true });
    fs.cpSync(source, destination, { recursive: true });
  }
  console.log(`${dryRun ? "would sync" : "synced"} Copilot skill ${skill}`);
}

const readme = path.join(agentSkills, "README.md");
if (fs.existsSync(readme) && !dryRun) fs.copyFileSync(readme, path.join(copilotSkills, "README.md"));
SCRIPT

if [[ "$DRY_RUN" == "1" ]]; then
  echo "Done (dry-run). GitHub Copilot mirror: .github/instructions/ + .github/skills/"
else
  echo "Done. GitHub Copilot mirror: .github/instructions/ + .github/skills/"
fi
