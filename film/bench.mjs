// node bench.mjs                                        makes the sample videos, shows them beside the approved look
// node bench.mjs approve                                makes the last run the approved look
// node bench.mjs score <video> <0-10> <tokens> <why>    notes what a fresh viewer got from the contact sheet
import { spawn } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { HOME } from "./speak.mjs";

const samples = ["wide", "phone", "mixed"];
const last = `${HOME}/bench/last`;
const approved = `${HOME}/bench/approved`;
const historyFile = `${HOME}/bench/history.jsonl`;
const history = existsSync(historyFile) ? readFileSync(historyFile, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
mkdirSync(`${HOME}/bench`, { recursive: true });
const note = (entry) => appendFileSync(historyFile, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
const scoresOf = (name) => history.filter(({ video }) => video === name).map(({ score }) => score);

const [command, ...args] = process.argv.slice(2);
if (command === "approve") {
  for (const name of samples) {
    for (const file of ["contact-sheet.png", `${name}.mp4`]) {
      cpSync(`${last}/${name}/${file}`, `${approved}/${name}/${file}`);
    }
  }
} else if (command === "score") {
  const [video, score, tokens, ...why] = args;
  if (!(score >= 0 && score <= 10 && tokens >= 0 && why.length > 0)) {
    throw new Error("usage: score <video> <0-10> <tokens> <why>");
  }
  note({ score: Number(score), tokens: Number(tokens), video, why: why.join(" ") });
  console.log(`${video}: ${score}, last time ${scoresOf(video).at(-1) ?? "none"}`);
} else {
  const runs = {};
  // One after the other: together they fight for the same processor, and the times mean nothing.
  for (const name of samples) {
    const start = Date.now();
    const code = await new Promise((resolve) => {
      spawn("node", [`${import.meta.dirname}/make.mjs`, `${import.meta.dirname}/samples/${name}.mjs`, `${last}/${name}`], { stdio: ["ignore", "ignore", "inherit"] }).on("exit", resolve);
    });
    if (code !== 0) {
      console.log(`${name}: failed`);
      process.exit(1);
    }
    runs[name] = { ...JSON.parse(readFileSync(`${last}/${name}/work/numbers.json`, "utf8")), making: (Date.now() - start) / 1000 };
  }
  const before = history.findLast((entry) => entry.runs)?.runs;
  note({ runs });
  console.table(
    Object.fromEntries(
      Object.entries(runs).map(([name, { loudness, making, seconds, still }]) => [
        name,
        {
          "made in": `${making.toFixed(0)} s`,
          "last run": before?.[name] ? `${before[name].making.toFixed(0)} s` : "",
          length: `${seconds.toFixed(1)} s`,
          "no change": `${still.seconds.toFixed(1)} s`,
          loudness,
          viewer: scoresOf(name).at(-1) ?? "",
          "last viewer": scoresOf(name).at(-2) ?? "",
        },
      ])
    )
  );
  const show = (side, name) =>
    existsSync(`${HOME}/bench/${side}/${name}`)
      ? `<div><img src="${side}/${name}/contact-sheet.png"><video controls src="${side}/${name}/${name}.mp4"></video></div>`
      : "<i>None yet</i>";
  writeFileSync(
    `${HOME}/bench/compare.html`,
    `<!doctype html><meta charset="utf-8"><title>Film look</title><style>body{font:15px system-ui;margin:24px}section{display:grid;gap:20px;grid-template-columns:1fr 1fr}img,video{display:block;margin-bottom:12px;width:100%}</style>${samples
      .map((name) => `<h2>${name}: approved, now</h2><section>${show("approved", name)}${show("last", name)}</section>`)
      .join("")}`
  );
  console.log(`${HOME}/bench/compare.html`);
}
