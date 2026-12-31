// node bench-clips.mjs           film and cut every sample clip, next to the approved one
// node bench-clips.mjs approve   make the last run the approved one
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const here = import.meta.dirname;
const home = join(process.env.TADA_HOME ?? join(homedir(), ".tada"), "clips"); // clips stay out of the repo
const [last, approved] = ["last", "approved"].map((d) => join(home, d));
const samples = readdirSync(join(here, "samples/clips")).filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", ""));
const clips = samples.filter((s) => s !== "checks");

// The scripts and every sample, so an edit to either asks for a new run.
const inputs = () => {
  const files = [...readdirSync(here).filter((f) => f.endsWith(".mjs")), "samples/demo.html", "photos/peaks.jpg", ...readdirSync(join(here, "fonts")).map((f) => `fonts/${f}`), ...samples.map((s) => `samples/clips/${s}.json`)];
  return createHash("sha256").update(files.map((f) => readFileSync(join(here, f))).join()).digest("hex");
};
const run = (command, args) => new Promise((done) => execFile(command, args, { encoding: "utf8" }, (error, stdout, stderr) => done({ failed: Boolean(error), stdout, stderr })));
const [command] = process.argv.slice(2);
if (command === "approve") {
  const done = join(last, "inputs");
  if (!existsSync(done) || readFileSync(done, "utf8") !== inputs()) throw new Error("a script or a sample changed, or the last run failed: run the bench first");
  mkdirSync(approved, { recursive: true });
  for (const s of clips) copyFileSync(join(last, `${s}.mp4`), join(approved, `${s}.mp4`));
} else if (command) {
  throw new Error("usage: bench-clips.mjs [approve]");
} else {
  rmSync(last, { recursive: true, force: true });
  mkdirSync(last, { recursive: true });
  const filmedFrom = inputs();
  const wrong = (await Promise.all(samples.map(make))).flat();
  writeFileSync(
    join(home, "compare.html"),
    `<!doctype html><meta charset="utf-8"><title>Tada clips</title><style>body{font:15px/1.5 system-ui;margin:32px auto;max-width:1720px;padding:0 24px;background:#eef0f3}div{display:grid;grid-template-columns:1fr 1fr;gap:20px}video{width:100%}</style>
<div><b>Approved</b><b>Now</b></div>${clips.map((s) => `<h2>${s}</h2><div>${["approved", "last"].map((d) => `<video src="${d}/${s}.mp4" controls muted></video>`).join("")}</div>`).join("")}`,
  );
  if (wrong.length) throw new Error(`clips are broken\n${wrong.join("\n")}`);
  writeFileSync(join(last, "inputs"), filmedFrom);
  console.log(join(home, "compare.html"));
}

// Returns what went wrong.
async function make(sample) {
  const start = performance.now();
  const spec = join(last, `${sample}.json`);
  copyFileSync(join(here, "samples/clips", `${sample}.json`), spec);
  const { size, shots } = JSON.parse(readFileSync(spec, "utf8"));
  const wrong = [];
  for (const [name, { page, late, fails, says }] of Object.entries(shots)) {
    const session = `tada-clip-${process.pid}-${sample}`;
    const browser = (...args) => run("agent-browser", ["--session", session, ...args]);
    const setup = [["set", "viewport", ...size.map(String)], ["open", `${pathToFileURL(join(here, "samples/demo.html"))}#${page}`]];
    await browser("open", "about:blank");
    for (const args of late ? setup.toReversed() : setup) await browser(...args);
    const { failed, stdout, stderr } = await run("node", [join(here, "record.mjs"), spec, name, session]);
    await browser("close");
    if (fails ? !failed || !stderr.includes(fails) : failed || (says && !new RegExp(says).test(stdout))) wrong.push(`${sample} ${name}: ${stderr.trim() || stdout.trim()}`);
  }
  if (sample === "checks" || wrong.length) return wrong;
  const { failed, stdout, stderr } = await run("node", [join(here, "cut.mjs"), spec]);
  console.log(`${sample}: made in ${((performance.now() - start) / 1000).toFixed(0)} s, ${stdout.trim().split("  ").at(-1)} long`);
  return failed ? [`${sample}: ${stderr.trim()}`] : [];
}
