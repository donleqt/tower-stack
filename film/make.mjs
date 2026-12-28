// One script file in, one finished video out.
// node make.mjs <script.mjs> <output folder> [all|covers|record|stills|edit] [steps, such as 3,5]
// node make.mjs <script.mjs> <output folder> look <seconds, such as 9.3,12>
// covers: only the title card and the first screen, once for each look in `covers`. record: only the steps. stills: the steps, the contact sheet and the covers. edit: the video again from the last recording.
// With steps, only those are filmed again, and new or changed lines. The rest keeps its pictures.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, closeAll, openPage, serve } from "./browser.mjs";
import { FPS, LEAD, lengthOf, record } from "./record.mjs";
import { speak } from "./speak.mjs";

const [file, folder, part = "all", again] = process.argv.slice(2);
const out = resolve(folder);
const work = `${out}/work`;
const { default: script } = await import(pathToFileURL(resolve(file)).href);
const name = script.name ?? basename(file, ".mjs");
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const time = (what) => {
  const start = Date.now();
  return () => console.log(`${what}: ${((Date.now() - start) / 1000).toFixed(0)} s`);
};

if (part === "look") {
  const at = again.split(",");
  ffmpeg(...at.flatMap((second) => ["-ss", second, "-i", `${out}/${name}.mp4`]), "-filter_complex", `${at.map((_, n) => `[${n}]trim=end_frame=1,scale=1280:-1[f${n}]`).join(";")};${at.map((_, n) => `[f${n}]`).join("")}concat=n=${at.length},tile=2x${Math.ceil(at.length / 2)}:padding=8`, "-frames:v", "1", `${out}/look.png`);
  process.exit(0);
}

const browser = await chromium.launch({ args: ["--allow-file-access-from-files"] });
const newTab = async () => {
  const tab = await browser.newPage({ viewport: { height: 1080, width: 1920 } });
  await tab.goto(new URL("edit.html", import.meta.url).href);
  return tab;
};
// Before the slow parts, so a long caption costs nothing.
const early = await newTab();
await early.evaluate((lines) => window.checkCaptions(lines), script.steps.map(({ say }) => ({ isPhone: script.view.height > script.view.width, say })));
await early.close();

/** Each look in `covers`, as the title card and as the first screen. */
const drawCovers = async (base, frame) => {
  for (const [n, look] of script.covers.entries()) {
    const tab = await newTab();
    await tab.evaluate((all) => window.load(all), {
      base: pathToFileURL(base).href,
      frames: Array(60).fill(frame),
      intro: { ...script.intro, length: 60 },
      look,
      outro: { ...script.outro, length: 60 },
      scenes: [[script.view]],
      steps: [{ from: 0, say: script.steps[0].say, texts: [], to: 60 }],
    });
    for (const [t, what] of [[30, "cover"], [90, "screen"]]) {
      await tab.evaluate((at) => window.seek(at), t);
      await tab.screenshot({ path: `${work}/${what}-${n + 1}.png` });
    }
    await tab.close();
  }
  ffmpeg(...script.covers.flatMap((_, n) => ["cover", "screen"].flatMap((what) => ["-i", `${work}/${what}-${n + 1}.png`])), "-filter_complex", `concat=n=${script.covers.length * 2}:v=1,scale=960:-1,tile=2x${script.covers.length}:padding=12`, "-frames:v", "1", `${out}/covers.png`);
};
if (part === "covers") {
  mkdirSync(work, { recursive: true });
  const { page } = await (script.open?.({ openPage, serve }) ?? openPage(script));
  await page.screenshot({ path: `${work}/screen.png` });
  await closeAll();
  await drawCovers(work, { images: ["screen.png"], scene: 0, x: -99, y: -99 });
  await browser.close();
  process.exit(0);
}

const lines = [script.intro, ...script.steps, script.outro].map(({ say, spoken = say }) => spoken);
const spoken = speak(lines, `${work}/voice`, script.voice);
if (part !== "edit") {
  const done = time("record");
  await record(script, spoken.slice(1, -1), async () => script.open?.({ openPage, serve }) ?? openPage(script), `${work}/recording`, again?.split(",").map(Number));
  await closeAll();
  done();
}
if (part === "record") {
  await browser.close();
  process.exit(0);
}

const { frames, scenes, steps } = JSON.parse(readFileSync(`${work}/recording/recording.json`, "utf8"));
if (steps.length !== script.steps.length || steps.some(({ seconds }, n) => seconds !== spoken[n + 1].seconds)) {
  throw new Error("The spoken lines changed since the recording. Record again.");
}
/** A word stands at the first step that shows it. */
const seen = new Set();
writeFileSync(`${out}/words.txt`, steps.map(({ words }, n) => `${n + 1}. ${script.steps[n].say}\n${words.filter((text) => text && !seen.has(text) && seen.add(text)).join(" | ")}\n`).join("\n"));
const data = {
  base: pathToFileURL(`${work}/recording`).href,
  frames,
  intro: { ...script.intro, length: lengthOf(spoken[0].seconds) },
  look: script.look,
  outro: { ...script.outro, length: lengthOf(spoken.at(-1).seconds) + FPS },
  scenes,
  steps: steps.map((step, n) => ({ ...step, say: script.steps[n].say })),
};
const open = async () => {
  const tab = await newTab();
  return { edit: await tab.evaluate((all) => window.load(all), data), session: await tab.context().newCDPSession(tab), tab };
};
const first = await open();
const { cut, from, total } = first.edit;
const numbers = { cut, seconds: total / FPS, words: [script.intro, ...script.steps, script.outro].map(({ say }) => say.split(/\s+/).length) };
/** Draws video frames, each tab one stretch of them. */
const draw = async (wanted, to, workers = 6) => {
  rmSync(to, { force: true, recursive: true });
  mkdirSync(to, { recursive: true });
  const tabs = [first, ...(await Promise.all(Array.from({ length: Math.min(workers, wanted.length) - 1 }, open)))];
  const size = Math.ceil(wanted.length / tabs.length);
  await Promise.all(
    tabs.map(async ({ session, tab }, worker) => {
      for (const [index, t] of [...wanted.entries()].slice(worker * size, (worker + 1) * size)) {
        await tab.evaluate((frame) => window.seek(frame), t);
        const { data: png } = await session.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
        writeFileSync(`${to}/${String(index).padStart(5, "0")}.png`, Buffer.from(png, "base64"));
      }
    })
  );
};

// Each step when its zoom holds, and both title cards.
const stills = [30, ...steps.map(({ still, to }) => from + (still ?? to - 8)), total - 30];
await draw(stills, `${work}/stills`);
ffmpeg("-i", `${work}/stills/%05d.png`, "-vf", `scale=960:-1,tile=3x${Math.ceil(stills.length / 3)}:padding=12`, "-frames:v", "1", `${out}/contact-sheet.png`);
if (part === "stills" && script.covers) await drawCovers(`${work}/recording`, { ...frames[0], x: -99, y: -99 });
if (part !== "stills") {
  const done = time("draw");
  await draw(Array.from({ length: total }, (_, t) => t), `${work}/frames`);
  done();
  // Shows the motion and the moments between the steps, which the contact sheet leaves out.
  ffmpeg("-framerate", String(FPS), "-i", `${work}/frames/%05d.png`, "-vf", `fps=1,scale=480:-1,tile=6x${Math.ceil(total / FPS / 6)}:padding=6`, "-frames:v", "1", `${out}/every-second.png`);
  // Between the title cards, which stand still on purpose.
  const picture = (t) => readFileSync(`${work}/frames/${String(t).padStart(5, "0")}.png`);
  const changes = frames.map((_, n) => from + n).filter((t) => t === from || !picture(t).equals(picture(t - 1)));
  const [still] = changes.map((t, n) => ({ at: t / FPS, seconds: ((changes[n + 1] ?? from + frames.length) - t) / FPS })).sort((a, b) => b.seconds - a.seconds);
  const starts = [0, ...steps.map((step) => from + step.from), from + frames.length];
  const delays = spoken.map((_, n) => `[${n + 1}]adelay=${Math.round(((starts[n] + LEAD) / FPS) * 1000)}[a${n}]`);
  ffmpeg(
    "-framerate", String(FPS), "-i", `${work}/frames/%05d.png`,
    ...spoken.flatMap(({ path }) => ["-i", path]),
    "-filter_complex",
    `[0]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v];${delays.join(";")};${spoken.map((_, n) => `[a${n}]`).join("")}amix=${spoken.length}:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000,apad[a]`,
    "-map", "[v]", "-map", "[a]", "-t", String(total / FPS),
    "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", `${out}/${name}.mp4`
  );
  const heard = execFileSync("ffmpeg", ["-v", "error", "-i", `${out}/${name}.mp4`, "-vn", "-af", "ebur128=metadata=1,ametadata=print:key=lavfi.r128.I:file=-", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1e8 });
  Object.assign(numbers, { loudness: Number(heard.trim().split("=").at(-1)), still });
  await draw([stills.at(script.poster ?? -2)], `${work}/poster`);
  ffmpeg("-i", `${work}/poster/00000.png`, `${out}/poster.png`);
  // They are quick to draw again and take gigabytes.
  rmSync(`${work}/frames`, { recursive: true });
}
await browser.close();
writeFileSync(`${work}/numbers.json`, JSON.stringify(numbers));
console.log(`length: ${numbers.seconds.toFixed(1)} s\nwords per line: ${numbers.words.join(" ")}`);
for (const [n, texts] of cut.entries()) {
  if (texts.length > 0) {
    console.log(`text cut in step ${n + 1}: ${texts.join(" | ")}`);
  }
}
if (numbers.still) {
  console.log(`longest without a change: ${numbers.still.seconds.toFixed(1)} s, at ${numbers.still.at.toFixed(1)} s\nloudness: ${numbers.loudness} LUFS`);
}
