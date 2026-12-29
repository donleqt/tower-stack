// Makes a video from a folder with ad.json, page.html and music.mjs. SKILL.md says how.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const [folder, command, ...rest] = process.argv.slice(2);
process.chdir(folder);
const ad = JSON.parse(readFileSync("ad.json", "utf8"));
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const python = `${homedir()}/.film/qwen/.venv/bin/python`;
const voice = fileURLToPath(new URL("voice.py", import.meta.url));

const openPages = async (count) => {
  const { chromium } = await import("../browser.mjs");
  const browser = await chromium.launch({ channel: "chromium" });
  const pages = await Promise.all(
    Array.from({ length: count }, async () => {
      const page = await browser.newPage({ viewport: { height: 1080, width: 1920 } });
      page.on("pageerror", (error) => console.error(`page.html: ${error.message}`));
      await page.goto(pathToFileURL("page.html").href);
      await page.evaluate(() => window.ready);
      return page;
    })
  );
  return { browser, pages };
};

const stills = async (times) => {
  rmSync("stills", { force: true, recursive: true });
  mkdirSync("stills");
  const { browser, pages: [page] } = await openPages(1);
  for (const [n, time] of times.entries()) {
    await page.evaluate((t) => window.seek(t), time);
    await page.screenshot({ path: `stills/${String(n).padStart(2, "0")}.png` });
  }
  await browser.close();
  ffmpeg("-i", "stills/%02d.png", "-vf", `scale=480:-1,tile=5x${Math.ceil(times.length / 5)}:padding=6`, "-frames:v", "1", "stills.png");
};

const FPS = 60;
// Pictures averaged into one frame. Fewer show as separate ghosts in a fast move.
const BLUR = 12;
const WORKERS = 6;
const video = async () => {
  const frames = Math.round(ad.seconds * FPS);
  const each = Math.ceil(frames / WORKERS);
  const { browser, pages } = await openPages(WORKERS);
  await Promise.all(
    pages.map(async (page, n) => {
      const out = spawn(
        "ffmpeg",
        ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", `${FPS * BLUR}`, "-i", "-", "-vf", `tmix=frames=${BLUR},select=eq(mod(n\\,${BLUR})\\,${BLUR - 1}),setpts=N/${FPS}/TB,scale=out_range=tv:out_color_matrix=bt709,format=yuv420p`, "-r", `${FPS}`, "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-crf", "14", "-preset", "fast", `part${n}.mp4`],
        { stdio: ["pipe", "inherit", "inherit"] }
      );
      const closed = new Promise((resolve) => out.on("close", resolve));
      for (let frame = n * each; frame < Math.min(frames, (n + 1) * each); frame++) {
        for (let k = 0; k < BLUR; k++) {
          await page.evaluate((t) => window.seek(t), frame / FPS + k / (FPS * BLUR * 2));
          if (!out.stdin.write(await page.screenshot({ quality: 95, type: "jpeg" }))) {
            await new Promise((resolve) => out.stdin.once("drain", resolve));
          }
        }
      }
      out.stdin.end();
      await closed;
    })
  );
  await browser.close();
  writeFileSync("parts.txt", pages.map((_, n) => `file part${n}.mp4`).join("\n"));
  ffmpeg("-f", "concat", "-i", "parts.txt", "-c", "copy", "silent.mp4");
  pages.forEach((_, n) => rmSync(`part${n}.mp4`));
  ffmpeg("-i", "silent.mp4", "-vf", `fps=${48 / ad.seconds},scale=400:-1,tile=6x8`, "-frames:v", "1", "video.png");
};

const reads = async (count) => {
  mkdirSync("reads", { recursive: true });
  const used = existsSync("reads/next") ? Number(readFileSync("reads/next", "utf8")) : 1;
  const half = Math.ceil(count / 2);
  await Promise.all(
    [[used, half], [used + half, count - half]].map(
      ([first, many]) =>
        new Promise((resolve, reject) => {
          const run = spawn(python, [voice, "read", first, many], { env: { ...process.env, HF_HUB_OFFLINE: "1" }, stdio: ["ignore", "ignore", "pipe"] });
          let said = "";
          run.stderr.on("data", (text) => { said += text; });
          run.on("close", (code) => (code ? reject(new Error(said)) : resolve()));
        })
    )
  );
  writeFileSync("reads/next", `${used + count}`);
  execFileSync(python, [voice, "cut"], { stdio: "inherit" });
};

const decibels = (...args) => {
  const { stderr } = spawnSync("ffmpeg", ["-hide_banner", ...args, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
  return Number(/mean_volume: ([-\d.]+)/.exec(stderr)?.[1]);
};

const mix = (read) => {
  const lines = JSON.parse(readFileSync("lines.json", "utf8"))[read];
  if (!lines) {
    throw new Error(`No read ${read} in lines.json.`);
  }
  if (readFileSync(`reads/${read}.txt`, "utf8") !== ad.lines.map((line) => line.say).join(" ")) {
    throw new Error(`Read ${read} says older lines. Run read again.`);
  }
  const at = ad.lines.map((line) => line.at);
  mkdirSync("work", { recursive: true });
  execFileSync("node", ["music.mjs"], { stdio: "inherit" });
  lines.forEach(([from, to], n) => {
    const start = Math.max(n ? lines[n - 1][1] / 100 : 0, from / 100 - 0.04);
    const end = Math.min(n + 1 < lines.length ? lines[n + 1][0] / 100 : to / 100 + 0.1, to / 100 + 0.1);
    const faster = Math.max(1, (to - from) / 100 / ((at[n + 1] ?? ad.seconds) - at[n] - 0.03));
    if (faster > 1) {
      console.log(`"${ad.lines[n].say}" sped up ${faster.toFixed(2)}x to fit`);
    }
    ffmpeg("-i", `reads/${read}.wav`, "-af", `atrim=${start}:${end},asetpts=PTS-STARTPTS,aresample=48000,atempo=${faster},afade=t=in:d=0.008,areverse,afade=t=in:d=0.03,areverse`, "work/cut.wav");
    // The same loudness for each line, or a quiet one drowns.
    ffmpeg("-i", "work/cut.wav", "-af", `volume=${Math.max(-12, Math.min(12, -20 - decibels("-i", "work/cut.wav")))}dB`, `work/${n}.wav`);
  });
  const voices = `${at.map((t, n) => `[${n + 1}]pan=stereo|c0=.9*c0|c1=.9*c0,adelay=${Math.round(t * 1000)}:all=1[v${n}]`).join(";")};${at.map((_, n) => `[v${n}]`).join("")}amix=inputs=${at.length}:normalize=0:duration=longest,apad=whole_dur=${ad.seconds},highpass=f=85,equalizer=f=180:t=q:w=1:g=1.5,equalizer=f=3500:t=q:w=1:g=1.5,acompressor=threshold=-20dB:ratio=3:attack=4:release=80:makeup=2.6`;
  ffmpeg(
    "-i", "music.wav", ...at.flatMap((_, n) => ["-i", `work/${n}.wav`]), "-filter_complex",
    `${voices},asplit=3[a][key][voice];[0]volume=-8dB[m];[m][key]sidechaincompress=threshold=0.03:ratio=8:attack=12:release=160,asplit[b][music];[a][b]amix=inputs=2:normalize=0,alimiter=limit=.9[mix]`,
    ...["mix", "voice", "music"].flatMap((name) => ["-map", `[${name}]`, "-t", `${ad.seconds}`, `work/${name}.wav`])
  );
  const out = `${ad.name}-${read}.mp4`;
  ffmpeg("-i", "silent.mp4", "-i", "work/mix.wav", "-af", "loudnorm=I=-14:TP=-1.5", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-shortest", out);
  const over = lines.map(([from, to], n) => Math.round(["voice", "music"].map((name) => decibels("-ss", `${at[n]}`, "-t", `${(to - from) / 100}`, "-i", `work/${name}.wav`)).reduce((a, b) => a - b)));
  console.log(`${out}: the voice is ${over.join(", ")} dB over the music, line by line`);
};

// Kokoro reads each line. The ad has its own voice, in `read` and `mix`.
const spoken = async () => {
  const { speak } = await import("../speak.mjs");
  return speak(ad.lines.map((line) => line.say), "voice");
};

const voices = async () => {
  for (const [n, { seconds }] of (await spoken()).entries()) {
    const { at, say } = ad.lines[n];
    const next = ad.lines[n + 1]?.at ?? ad.seconds;
    console.log(`${seconds.toFixed(2)} s, at ${at}${at + seconds > next ? ", RUNS INTO THE NEXT" : ""}: ${say}`);
  }
};

const sound = async () => {
  execFileSync("node", ["music.mjs"], { stdio: "inherit" });
  const files = ad.lines?.length ? await spoken() : [];
  const lines = files.map((_, n) => `[${n + 2}]aresample=48000,pan=stereo|c0=c0|c1=c0,adelay=${Math.round(ad.lines[n].at * 1000)}:all=1[v${n}]`);
  const mixed = files.length
    ? `${lines.join(";")};${files.map((_, n) => `[v${n}]`).join("")}amix=inputs=${files.length}:normalize=0:duration=longest,apad=whole_dur=${ad.seconds},asplit[voice][key];[1]volume=-7dB[m];[m][key]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=300[music];[voice][music]amix=inputs=2:normalize=0`
    : "[1]anull";
  ffmpeg("-i", "silent.mp4", "-i", "music.wav", ...files.flatMap(({ path }) => ["-i", path]), "-filter_complex", `${mixed},loudnorm=I=-15:TP=-1.5[mix]`, "-map", "0:v", "-map", "[mix]", "-t", `${ad.seconds}`, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", `${ad.name}.mp4`);
};

const commands = { mix: () => rest.forEach(mix), read: () => reads(Number(rest[0] ?? 12)), sound, stills: () => stills(rest[0].split(",").map(Number)), video, voice: voices };
if (!commands[command]) {
  throw new Error(`Commands: ${Object.keys(commands).join(", ")}`);
}
await commands[command]();
