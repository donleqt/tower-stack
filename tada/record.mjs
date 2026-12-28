// node record.mjs <spec.json> <shot> <agent-browser session>
// Films every step of a shot on the open page, with a still before and after each. Never guesses.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { ffmpeg, openBrowser } from "./browser.mjs";
import { looksSame } from "./same.mjs";

const [file, name, session] = process.argv.slice(2);
const base = resolve(file ?? "").replace(/\.json$/, "");
const run = openBrowser(session);
const browser = (...args) => run(args);
const inPage = (fn, arg) => run(["eval", "--stdin"], `(${fn})(${JSON.stringify(arg)})`).result;

try {
  if (!session || !/^[^.]+\.json$/.test(basename(file))) throw new Error("usage: record.mjs <spec.json> <shot> <session>, no other dot in the name");
  const { steps, slow = 1 } = JSON.parse(readFileSync(file, "utf8")).shots[name] ?? {};
  if (!steps?.length) throw new Error(`no steps for "${name}" in ${file}`);
  for (const f of readdirSync(dirname(base))) if (f.startsWith(`${basename(base)}-film-${name}.`)) rmSync(join(dirname(base), f)); // a failed take leaves nothing old behind
  rmSync(`${base}.${name}.film.json`, { force: true });
  browser("mouse", "move", "9999", "9999"); // so no button is lit up before its press
  const films = [];
  for (const [i, step] of steps.entries()) films.push(await film(step, i + 1, slow));
  writeFileSync(`${base}.${name}.film.json`, JSON.stringify({ steps, slow, films }));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}

async function film({ press, do: command, say, then }, n, slow) {
  if (!press === !command) throw new Error(`step ${n} needs either "press" or "do"`);
  if (!say && !then) throw new Error(`step ${n} says nothing: add "say" or "then"`);
  if (say && !say.at && !press) throw new Error(`step ${n}: "say" needs an "at"`);
  if (then && !then.at) throw new Error(`step ${n}: "then" needs an "at"`);
  inPage(hideCaret);
  const start = still(`${n}-start`, [press, say?.at]);
  const tap = start.boxes[press];
  const movie = `${base}-film-${name}.${n}.mp4`;
  browser("record", "start", movie, "--fps", "60");
  try {
    await wait(700);
    inPage(follow, slow);
    if (tap) for (const way of [["move", ...middle(tap)], ["down"], ["up"]]) browser("mouse", ...way);
    else for (const one of Array.isArray(command[0]) ? command : [command]) run(one);
    await settled(n, slow, then?.at);
  } finally {
    browser("record", "stop");
  }
  const { animations } = inPage(() => {
    const seen = window.tada;
    seen?.stop();
    return { animations: seen?.count ?? 0 };
  });
  const end = still(`${n}-end`, [then?.at]);
  const likeness = same(movie, end.picture);
  if (likeness < 0.9) throw new Error(`step ${n}: the film does not look like the page (${likeness}): set the viewport first, then open the page`);
  const all = movement(movie);
  const there = then ? movement(movie, end.boxes[then.at], end.viewport) : {}; // a new digit is too small for the whole window
  const from = all.from === undefined ? there.from : Math.min(all.from, there.from ?? all.from);
  const to = all.to === undefined ? there.to : Math.max(all.to, there.to ?? all.to);
  if (from === undefined && !looksSame(...[start, end].map((s) => readFileSync(s.picture, "base64")))) throw new Error(`step ${n}: something small changed that the film does not show: point "then" at it`);
  if (from !== undefined && slow > 1 && !animations) throw new Error(`step ${n}: "slow" works on CSS and Web Animations only, and this page moves by script or loads anew: leave "slow" out`);
  console.log(`step ${n}: ${from === undefined ? "nothing moved" : `moved for ${(to - from).toFixed(2)} s`}`);
  return { movie, from, to, start, end, opens: there.to ?? to };
}

function middle({ x, y, w, h }) {
  return [x + w / 2, y + h / 2].map((v) => `${Math.round(v)}`);
}

// The capture script checks and saves the window with the named elements in it.
function still(shot, targets) {
  const spec = `${base}-film-${name}.json`;
  writeFileSync(spec, JSON.stringify({ shots: { [shot]: { crop: "body", hover: true, notes: targets.filter(Boolean).map((at) => ({ at })) } } }));
  inPage(hold);
  try {
    const { status, stderr } = spawnSync("node", [join(import.meta.dirname, "capture.mjs"), spec, shot, session], { encoding: "utf8" });
    if (status !== 0) throw new Error(`step ${shot}: ${stderr.trim()}`);
  } finally {
    rmSync(spec);
    inPage(release);
  }
  return { picture: `${base}-film-${name}.${shot}.png`, ...JSON.parse(readFileSync(`${base}-film-${name}.${shot}.boxes.json`, "utf8")) };
}

// Run in the page, round a still: it stops what moves, and the film must show it moving.
function hold() {
  window.tadaHeld = document.getAnimations().filter((a) => a.playState === "running" && a.effect.getComputedTiming().endTime > 1000).map((a) => [a, a.currentTime]);
}
function release() {
  for (const [a, time] of window.tadaHeld) if (a.playState !== "running") Object.assign(a, { currentTime: time }).play();
}

// Runs in the page: the text cursor blinks for good, so a page with one never comes to rest.
function hideCaret() {
  if (!document.querySelector("#tada-caret")) document.head.insertAdjacentHTML("beforeend", '<style id="tada-caret">* { caret-color: transparent !important }</style>');
}

// Runs in the page: slows each animation as it starts, and keeps the time of the last change and the open requests.
function follow(slow) {
  if (window.tada?.on) return;
  const seen = new Set();
  const { fetch } = window;
  const { send } = XMLHttpRequest.prototype;
  const state = { count: 0, changed: performance.now(), on: true, open: 0, leaving: false };
  const answered = () => {
    state.open--;
    state.changed = performance.now();
  };
  const watch = new MutationObserver(() => (state.changed = performance.now()));
  watch.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  state.stop = () => {
    state.on = false;
    watch.disconnect();
    window.fetch = fetch;
    XMLHttpRequest.prototype.send = send;
  };
  window.fetch = async (...args) => {
    state.open++;
    const answer = await fetch(...args).catch((e) => {
      answered();
      throw e;
    });
    answer.clone().arrayBuffer().catch(() => {}).finally(answered); // the first bytes are not the answer yet
    return answer;
  };
  XMLHttpRequest.prototype.send = function (...args) {
    state.open++;
    this.addEventListener("loadend", answered, { once: true });
    return send.apply(this, args);
  };
  window.navigation?.addEventListener("navigate", (e) => (state.leaving = !e.destination.sameDocument && e.downloadRequest === null));
  for (const end of ["navigatesuccess", "navigateerror"]) window.navigation?.addEventListener(end, () => (state.leaving = false));
  window.tada = state;
  const frame = () => {
    for (const a of document.getAnimations().filter((a) => a.timeline === document.timeline)) {
      if (a.effect.getComputedTiming().endTime !== Infinity && a.playState === "running") state.changed = performance.now();
      if (seen.has(a)) continue;
      seen.add(a);
      const parts = new Set(a.effect.getKeyframes().flatMap(Object.keys));
      if ([...parts].some((p) => !/color|background|shadow|outline|offset|easing|composite/i.test(p))) state.count++; // a button lighting up is no movement
      if (slow > 1) a.playbackRate /= slow;
    }
    if (state.on) requestAnimationFrame(frame);
  };
  frame();
}

// Done when nothing changes any more and the answer is there. A request may stay open for good, so 8 s is enough once the answer shows.
async function settled(n, slow, at, began = Date.now()) {
  await wait(200);
  inPage(follow, slow); // again, after a new page
  inPage(hideCaret);
  const { still, there, quiet } = inPage((at) => {
    const [css, text = ""] = at?.split(" >> ") ?? [];
    const there = !at || [...document.querySelectorAll(css)].some((e) => e.checkVisibility() && e.textContent.replace(/\s+/g, " ").includes(text));
    return { still: document.readyState === "complete" && performance.now() - window.tada?.changed > 800, there, quiet: !window.tada?.open && !window.tada?.leaving }; // a page that just loaded has no tada yet
  }, at);
  if (still && there && (quiet || Date.now() - began > 8000)) return;
  const waited = Math.round((Date.now() - began) / 1000);
  if (still && quiet && waited > 8) throw new Error(`step ${n}: "${at}" did not show in ${waited} s`);
  if (waited > 30) throw new Error(`step ${n}: not done after ${waited} s: stop what keeps moving, or use a lower "slow"`);
  await settled(n, slow, at, began);
}

// How much the end of the film looks like the still of it, 0 to 1. A phone window can come out squeezed. One size for both: at 3x an odd height differs by a pixel.
function same(movie, picture) {
  const { stderr } = ffmpeg(["-hide_banner", "-sseof", "-0.2", "-i", movie, "-i", picture, "-lavfi", "[0]scale=240:240,format=gray[a];[1]scale=240:240,format=gray[b];[a][b]ssim", "-frames:v", "1", "-f", "null", "-"], 60000);
  return Number(stderr.match(/All:([\d.]+)/)?.[1] ?? 0);
}

// When the film, or one box in it, first and last moves. Nothing when it stands still.
function movement(movie, box, viewport) {
  const part = box ? `crop=iw*${box.w / viewport.w}:ih*${box.h / viewport.h}:iw*${box.x / viewport.w}:ih*${box.y / viewport.h},` : "";
  const { status, stderr } = ffmpeg(["-hide_banner", "-i", movie, "-vf", `${part}freezedetect=n=0.0003:d=0.25`, "-f", "null", "-"], 60000);
  if (status !== 0) throw new Error(`ffmpeg could not read ${movie}: ${stderr.trim().split("\n").at(-1)}`);
  const times = (edge) => [...stderr.matchAll(new RegExp(`freeze_${edge}: ([\\d.]+)`, "g"))].map((m) => Number(m[1]));
  const [stops, starts] = [times("start"), times("end")];
  const rest = stops.findIndex((_, i) => !(starts[i] < 0.6)); // the recorder's first frames may flicker
  if (rest < 0 || stops[rest] > 0.4) throw new Error("the page was already moving before the step: wait for it, or stop what moves");
  if (starts[rest] === undefined) return {};
  if (stops.length === starts.length) throw new Error("the film ended while the page was still moving");
  return { from: starts[rest] - 1 / 60, to: stops.at(-1) + 1 / 30 };
}
