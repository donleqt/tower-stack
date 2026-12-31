// node bench.mjs                                      capture and draw every sample, compare with the approved look
// node bench.mjs approve                              make the last run the approved look
// node bench.mjs score <sample> <0-10> <tokens> [why] note what a fresh reader got from the picture
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { openBrowser } from "./browser.mjs";
import { draw } from "./draw.mjs";
import { looksSame } from "./same.mjs";

const here = import.meta.dirname;
const home = process.env.TADA_HOME ?? join(homedir(), ".tada"); // pictures and scores stay out of the repo
const dirs = { mine: join(home, "samples"), last: join(home, "last"), approved: join(home, "approved"), scored: join(home, "scored") };
for (const d of Object.values(dirs)) mkdirSync(d, { recursive: true });
const historyFile = join(home, "history.jsonl");
const history = existsSync(historyFile) ? readFileSync(historyFile, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
const note = (entry) => appendFileSync(historyFile, `${JSON.stringify({ at: new Date().toISOString(), version, ...entry })}\n`);
const version = createHash("sha256")
  .update(["look.mjs", "draw.mjs", "ink.mjs", "capture.mjs", "browser.mjs", "same.mjs", "photos/peaks.jpg", ...readdirSync(join(here, "fonts")).map((f) => `fonts/${f}`)].map((f) => readFileSync(join(here, f))).join())
  .digest("hex")
  .slice(0, 7);
const base64 = (file) => readFileSync(file, "base64");
const specs = (dir) => readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".boxes.json"));
const pictures = (dir) => specs(dir).flatMap((f) => [".png", ".on-dark.png"].map((end) => f.replace(".json", end))).filter((f) => existsSync(join(dir, f)));
// The look and every sample, so an edit to either asks for a new run.
const inputs = () => {
  const hash = createHash("sha256").update(version);
  for (const dir of [join(here, "samples"), dirs.mine]) for (const f of readdirSync(dir).filter((f) => /^[^.].*\.(json|png|html)$/.test(f)).sort()) hash.update(f).update(readFileSync(join(dir, f)));
  return hash.digest("hex");
};

process.on("uncaughtException", (e) => {
  console.error(e.message);
  process.exit(1);
});

const [command, ...args] = process.argv.slice(2);
if (command === "approve") {
  needFreshRun();
  for (const f of readdirSync(dirs.approved)) rmSync(join(dirs.approved, f));
  for (const f of pictures(dirs.last)) copyFileSync(join(dirs.last, f), join(dirs.approved, f));
  note({ approved: true });
  console.log(`approved ${version}`);
} else if (command === "score") {
  needFreshRun();
  const [sample, score, tokens, ...why] = args;
  if (!pictures(dirs.last).includes(`${sample}.png`) || !(score >= 0 && score <= 10) || !(tokens >= 0)) throw new Error("usage: score <sample> <0-10> <tokens> [why]");
  copyFileSync(join(dirs.last, `${sample}.png`), join(dirs.scored, `${sample}.png`)); // what the reader saw
  note({ sample, score: Number(score), tokens: Number(tokens), why: why.join(" ") });
} else if (command) {
  throw new Error("usage: bench.mjs [approve | score <sample> <0-10> <tokens> [why]]");
} else {
  run();
}

// A failed or older run must not be approved or scored.
function needFreshRun() {
  const done = join(dirs.last, "inputs");
  if (!existsSync(done) || readFileSync(done, "utf8") !== inputs()) throw new Error("the look or a sample changed, or the last run failed: run the bench first");
}

function stateOf(files) {
  const olds = files.map((f) => join(dirs.approved, basename(f)));
  if (!olds.every(existsSync)) return "new";
  return files.every((f, i) => looksSame(...[olds[i], f].map(base64))) ? "same" : "changed";
}

function run() {
  const drawnFrom = inputs();
  const session = `tada-bench-${process.pid}`;
  const browser = openBrowser(session);
  const capture = {};
  const wrong = [];
  const twice = specs(dirs.mine).filter((f) => existsSync(join(here, "samples", f)));
  if (twice.length) throw new Error(`rename your own ${twice.join(", ")}, the skill has a sample with that name`);
  rmSync(dirs.last, { recursive: true });
  cpSync(dirs.mine, dirs.last, { recursive: true });
  try {
    for (const file of specs(join(here, "samples"))) {
      const spec = join(dirs.last, file);
      copyFileSync(join(here, "samples", file), spec);
      const { size, shots } = JSON.parse(readFileSync(spec, "utf8"));
      for (const [name, { page = name, fails, says }] of Object.entries(shots)) {
        browser(["open", `${pathToFileURL(join(here, "samples/demo.html"))}#${page}`]);
        browser(["set", "viewport", ...size.map(String), "2"]);
        const start = performance.now();
        const { status, stdout, stderr } = spawnSync("node", [join(here, "capture.mjs"), spec, name, session], { encoding: "utf8" });
        if (fails ? status === 0 || !stderr.includes(fails) : status !== 0) wrong.push(`${file} ${name}: ${stderr.trim() || "captured, but must fail"}`);
        else if (says && !stdout.includes(says)) wrong.push(`${file} ${name}: must say ${says}, says ${stdout}`);
        (capture[file] ??= []).push((performance.now() - start) / 1000);
      }
      if (file === "checks.json") rmSync(spec); // nothing to draw
    }
  } finally {
    browser(["close"]);
  }
  if (wrong.length) throw new Error(`capture is broken\n${wrong.join("\n")}`);

  const names = specs(dirs.last);
  const drawn = draw(names.map((f) => join(dirs.last, f)));
  const samples = names.map((f, i) => {
    const { claim, shots } = JSON.parse(readFileSync(join(dirs.last, f), "utf8"));
    const sample = basename(f, ".json");
    return {
      sample,
      claim: claim ?? Object.values(shots).map((s) => s.claim).join(" / "),
      seconds: drawn[i].seconds + (capture[f] ?? []).reduce((a, b) => a + b, 0),
      zoom: drawn[i].zoom,
      state: stateOf([drawn[i].out, drawn[i].night].filter(Boolean)),
    };
  });
  const before = history.findLast((h) => h.samples);
  note({ samples: samples.map(({ claim, state, ...s }) => s) });
  const reader = (sample) => {
    const { score } = history.findLast((h) => h.sample === sample) ?? {};
    if (score === undefined) return "";
    return `${score}${looksSame(...[dirs.scored, dirs.last].map((d) => base64(join(d, `${sample}.png`)))) ? "" : " (old picture)"}`;
  };
  console.table(
    Object.fromEntries(
      samples.map((s) => [
        s.sample,
        {
          look: s.state,
          seconds: s.seconds.toFixed(1),
          "last run": before?.samples.find((b) => b.sample === s.sample)?.seconds.toFixed(1) ?? "",
          "app size": `${Math.round(s.zoom * 100)}%`,
          reader: reader(s.sample),
        },
      ]),
    ),
  );

  const escape = (t) => t.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  const picture = (dir, s) =>
    `<div>${[`${s.sample}.png`, `${s.sample}.on-dark.png`].filter((f) => existsSync(join(dirs[dir], f))).map((f) => `<a href="${dir}/${f}"><img src="${dir}/${f}?${version}"></a>`).join("") || "<i>None yet</i>"}</div>`;
  const page = join(home, "compare.html");
  writeFileSync(
    page,
    `<!doctype html><meta charset="utf-8"><title>Tada look</title><style>
body{font:15px/1.5 system-ui;margin:32px auto;max-width:1720px;padding:0 24px;background:#eef0f3;color:#16181d}h2{font-size:17px;margin:40px 0 10px}h2 small{color:#66707c;font-weight:500;margin-left:8px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start}img{width:100%;border-radius:8px;display:block}header{display:grid;grid-template-columns:1fr 1fr;gap:20px;position:sticky;top:0;background:#eef0f3;padding:10px 0;font-weight:650;z-index:1}</style>
<header><span>Approved</span><span>Now</span></header>${samples
      .toSorted((a, b) => (a.state === "same") - (b.state === "same"))
      .map((s) => `<h2>${escape(s.claim)}<small>${s.sample}, ${s.state}</small></h2><div class="two">${picture("approved", s)}${picture("last", s)}</div>`)
      .join("")}`,
  );
  writeFileSync(join(dirs.last, "inputs"), drawnFrom);
  console.log(page);
}
