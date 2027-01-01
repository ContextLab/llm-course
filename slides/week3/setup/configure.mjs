// Points OpenCode and the oh-my-opencode plugin at the course's local model.
// setup.sh and setup.ps1 run this with Bun; it is safe to run again and again.
//
//   bun configure.mjs --model course-qwen4 --label "Qwen4 35B" --context 65536
//
// It adds to the settings that are already there. It never replaces a model you
// chose yourself, and it saves a copy of a file before changing it.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    model: { type: "string" },
    label: { type: "string" },
    context: { type: "string", default: "65536" },
  },
});
if (!args.model) throw new Error("--model is required");

const HOSTED = "Qwen/Qwen4-35B-A3B";
const OLD_BILLING = "contextlab"; // what an earlier version of this script set
const ours = `ollama/${args.model}`;
const isCourseModel = (m) => typeof m === "string" && m.startsWith("ollama/course-");

// These files may hold comments and trailing commas; JSON.parse takes neither.
// Quoted strings are matched first, so "http://..." is left alone.
function plain(text) {
  const keepStrings = (m) => (m[0] === '"' ? m : "");
  return text
    .replace(/^\uFEFF/, "")
    .replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, keepStrings)
    .replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, keepStrings);
}

function read(path) {
  if (!existsSync(path)) return {};
  const text = readFileSync(path, "utf8");
  if (!text.trim()) return {};
  try {
    return JSON.parse(plain(text)) ?? {};
  } catch (e) {
    console.error(`Can't read ${path}: ${e.message}\nFix or rename that file, then run the setup again.`);
    process.exit(1);
  }
}

function save(path, before, after) {
  if (JSON.stringify(before) === JSON.stringify(after)) {
    console.log(`    already set: ${path}`);
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    copyFileSync(path, `${path}.backup-${stamp}`);
  }
  writeFileSync(path, JSON.stringify(after, null, 2) + "\n");
  console.log(`    updated: ${path}`);
}

// ---- OpenCode ----
const configHome = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
const folder = join(configHome, "opencode");
const jsonc = join(folder, "opencode.jsonc");
const opencodePath = existsSync(jsonc) ? jsonc : join(folder, "opencode.json");
const before = read(opencodePath);
const config = structuredClone(before);

config.$schema ??= "https://opencode.ai/config.json";
config.autoupdate ??= false; // an update to OpenCode 2 would break the plugin
config.provider ??= {};

const local = (config.provider.ollama ??= {});
local.npm ??= "@ai-sdk/openai-compatible";
local.name ??= "Ollama";
local.options ??= {};
local.options.baseURL ??= "http://127.0.0.1:11434/v1";
local.models ??= {};
for (const name of Object.keys(local.models)) {
  if (isCourseModel(`ollama/${name}`) && name !== args.model) delete local.models[name];
}
local.models[args.model] = {
  name: `${args.label ?? args.model} (this computer)`,
  tool_call: true,
  reasoning: true,
  limit: { context: Number(args.context), output: 8192 },
  // The small models can think for minutes before a one-line answer.
  ...(args.model.includes("qwen3.5") && { options: { reasoningEffort: "none" } }),
};

// The same model, run by Hugging Face. It needs a token, which each student
// adds in OpenCode with /connect; this script never asks for one.
const hosted = (config.provider.huggingface ??= {});
hosted.options ??= {};
hosted.options.headers ??= {};
// Students pay for the hosted model with their own credits.
if (hosted.options.headers["X-HF-Bill-To"] === OLD_BILLING) delete hosted.options.headers["X-HF-Bill-To"];
hosted.models ??= {};
hosted.models[HOSTED] ??= { name: "Qwen4 35B (Hugging Face)" };

for (const key of ["model", "small_model"]) {
  if (!config[key] || isCourseModel(config[key])) config[key] = ours;
  else console.log(`    keeping your ${key}: ${config[key]}`);
}
save(opencodePath, before, config);

// ---- oh-my-opencode (now called oh-my-openagent) ----
const omoPath = join(homedir(), ".omo", "omo.jsonc");
const omoBefore = read(omoPath);
const omo = structuredClone(omoBefore);
const plugin = (omo["[opencode]"] ??= {});

// With no paid account, the plugin's installer points every agent at a model
// from OpenCode Zen. Swap those for the local one unless the student uses Zen.
const authPath = join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "opencode", "auth.json");
const usesZen = existsSync(authPath) && "opencode" in read(authPath);
const replaceable = (m) => !m || isCourseModel(m) || (!usesZen && m.startsWith("opencode/"));

const AGENTS = ["sisyphus", "hephaestus", "oracle", "librarian", "explore", "multimodal-looker",
  "prometheus", "metis", "momus", "atlas", "sisyphus-junior"];
const CATEGORIES = ["visual-engineering", "deep", "quick", "unspecified-low", "unspecified-high"];
for (const [group, known] of [["agents", AGENTS], ["categories", CATEGORIES]]) {
  const entries = (plugin[group] ??= {});
  for (const name of new Set([...known, ...Object.keys(entries)])) {
    entries[name] ??= {};
    if (replaceable(entries[name].model)) entries[name].model = ours;
  }
}

// One laptop runs one request at a time, so let helper agents take turns.
plugin.background_task ??= {};
plugin.background_task.providerConcurrency ??= {};
plugin.background_task.providerConcurrency.ollama ??= 1;
plugin.telemetry ??= false;
save(omoPath, omoBefore, omo);
