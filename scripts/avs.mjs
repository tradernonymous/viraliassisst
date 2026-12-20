#!/usr/bin/env node
/**
 * AVS CLI - the single entrypoint for Studio, analysis, planning, rendering, QA and delivery.
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs, cliError, print, readJson, writeJson } from "./lib.mjs";
import { ROOT } from "./paths.mjs";
import { createProject, loadProject, projectExists, projectDir, addSource } from "../studio/project.mjs";
import { normalizeProduction, compileHandoff, validateProduction, listTemplates } from "../studio/compiler.mjs";
import { analyzeCommand } from "./commands/analyze.mjs";
import { renderCommand, validateCommand } from "./commands/render.mjs";
import { qaCommand, packageCommand } from "./commands/qa.mjs";
import { preflightCommand, templateCommand, brandCommand, referenceCommand, cacheCommand, studioCommand } from "./commands/extras.mjs";

const HELP = `AVS - local-first agentic video studio

Usage: avs <command> [options]

Media and projects
  init <slug>                     Create projects/<slug>/
  ingest <slug> <path...>          Register media (never copied or modified) [--role primary|supplemental-audio|supplemental-image|broll]
  analyze <slug>                  Probe, ASR, scenes, audio, tracks (cached) [--stages a,b] [--model small] [--ocr] [--map] [--force]
  plan <slug>                     Resolve auto choices [--values file.json]
  handoff <slug>                  Write handoff/ from the saved preset or --values
  validate <slug>                Validate edit.json [--edit path]
  render <slug>                   Render edit.json [--draft] [--final] [--out path] [--edit path] [--dry-run]
  qa <slug>                       Deterministic QA of the latest render [--file path]
  package <slug>                  Deliver output/: clip, captions, thumbnails, OTIO, publish.md

Studio and config
  studio                          Start the single-page Studio [--port N] [--no-open]
  preflight                       Check hardware, tools, models and disk
  template list|check [AV-12]      Inspect template contracts
  brand import <kind> <value>      Import a brand bundle --project <slug> (kind: neutral|saved|local|design-md|tokens|github|website)
  brand memory <show|save|propose> <id>  Persistent brand editing memory (grade/bookends); save needs approved record JSON via --from
  reference analyze <url|path>     Analyze a reference video --project <slug>
  cache status|prune              Generated caches only [--project <slug>] [--yes] [--older-than days]

Global
  --help, --version
Exit codes: 0 ok, 1 failure, 2 usage, 3 validation, 4 missing dependency, 5 render failure, 6 QA failure
`;

function valuesFor(slug, flags) {
  if (flags.values) return readJson(path.resolve(flags.values));
  const project = loadProject(slug);
  if (project.preset) return project.preset;
  return {};
}

async function planOrHandoff(slug, flags, { write }) {
  const project = loadProject(slug);
  const values = normalizeProduction(valuesFor(slug, flags));
  const errors = validateProduction(values);
  if (errors.length) throw cliError("Invalid configuration: " + errors.map(e => `${e.field}: ${e.message}`).join("; "), 3, { errors });
  const { files, production } = compileHandoff(project, values);
  if (write) {
    const dir = path.join(projectDir(slug), "handoff");
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  } else {
    writeJson(path.join(projectDir(slug), "edits", "plan.json"), {
      schemaVersion: 1, requested: production.requested, resolved: production.resolved,
      auto: production.auto, reasons: production.reasons, digest: production.digest
    });
  }
  return {
    ok: true, slug, digest: production.digest,
    resolved: production.resolved, auto: production.auto, reasons: production.reasons,
    written: write ? "handoff/" : "edits/plan.json"
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "--help" || cmd === "help") { console.log(HELP); return; }
  if (cmd === "--version" || cmd === "version") { console.log("avs 0.1.0"); return; }
  const { _, flags } = parseArgs(rest);

  switch (cmd) {
    case "init": {
      if (!_[0]) throw cliError("usage: avs init <slug>", 2);
      const p = createProject(_[0], { name: flags.name });
      print({ ok: true, project: p.id, dir: path.relative(ROOT, projectDir(p.id)) });
      return;
    }
    case "ingest": {
      const [slug, ...paths] = _;
      if (!slug || !paths.length) throw cliError("usage: avs ingest <slug> <path...> [--role ...]", 2);
      const project = loadProject(slug);
      const added = [];
      for (const p of paths) added.push(await addSource(project, path.resolve(p), flags.role || "primary"));
      print({ ok: true, project: slug, sources: added.map(s => ({ id: s.id, path: s.path, kind: s.kind, durationSec: s.durationSec })) });
      return;
    }
    case "analyze": {
      const slug = _[0];
      if (!slug) throw cliError("usage: avs analyze <slug>", 2);
      print(await analyzeCommand(slug, flags));
      return;
    }
    case "plan": {
      const slug = _[0];
      if (!slug) throw cliError("usage: avs plan <slug>", 2);
      print(await planOrHandoff(slug, flags, { write: false }));
      return;
    }
    case "handoff": {
      const slug = _[0];
      if (!slug) throw cliError("usage: avs handoff <slug>", 2);
      print(await planOrHandoff(slug, flags, { write: true }));
      return;
    }
    case "validate": {
      const slug = _[0];
      if (!slug) throw cliError("usage: avs validate <slug> [--edit path]", 2);
      print(validateCommand(slug, flags));
      return;
    }
    case "render": {
      const slug = _[0];
      if (!slug) throw cliError("usage: avs render <slug> [--draft]", 2);
      print(await renderCommand(slug, flags));
      return;
    }
    case "qa": {
      const slug = _[0];
      if (!slug) throw cliError("usage: avs qa <slug>", 2);
      const result = await qaCommand(slug, flags);
      print(result);
      if (!result.ok) process.exitCode = 6;
      return;
    }
    case "package": {
      const slug = _[0];
      if (!slug) throw cliError("usage: avs package <slug>", 2);
      print(await packageCommand(slug, flags));
      return;
    }
    case "preflight": print(preflightCommand()); return;
    case "template": print(templateCommand(_[0], _[1])); return;
    case "brand": print(brandCommand(_, flags)); return;
    case "reference": {
      if (_[0] !== "analyze") throw cliError("usage: avs reference analyze <url|path> --project <slug>", 2);
      print(await referenceCommand(_.slice(1), flags));
      return;
    }
    case "cache": print(cacheCommand(_[0], flags)); return;
    case "studio": await studioCommand(flags); return;
    default: throw cliError(`unknown command "${cmd}" - see avs --help`, 2);
  }
}

main().catch((err) => {
  console.error(`avs: ${err.message}`);
  if (process.env.AVS_DEBUG && err.stack) console.error(err.stack);
  process.exit(err.code || 1);
});
