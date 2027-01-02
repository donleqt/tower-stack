// The ad's voice, run in the folder with ad.json: `seconds`, and `lines` of { "say", "at" }.
// node voice.mjs read <count>                   reads the script with Qwen and measures each read
// node voice.mjs mix <video.mp4> <reads...>     ad-<read>.mp4: the rendered video with that voice over its music and sounds
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const [command, ...rest] = process.argv.slice(2);
const ad = JSON.parse(readFileSync("ad.json", "utf8"));
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
const python = `${homedir()}/.film/qwen/.venv/bin/python`;
const voice = fileURLToPath(new URL("voice.py", import.meta.url));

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

const mix = (video, read) => {
  const lines = JSON.parse(readFileSync("lines.json", "utf8"))[read];
  if (!lines) {
    throw new Error(`No read ${read} in lines.json.`);
  }
  if (readFileSync(`reads/${read}.txt`, "utf8") !== ad.lines.map((line) => line.say).join(" ")) {
    throw new Error(`Read ${read} says older lines. Run read again.`);
  }
  const at = ad.lines.map((line) => line.at);
  mkdirSync("work", { recursive: true });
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
    "-i", video, ...at.flatMap((_, n) => ["-i", `work/${n}.wav`]), "-filter_complex",
    `${voices},asplit=3[a][key][voice];[0:a]aresample=48000,volume=-8dB,apad=whole_dur=${ad.seconds}[m];[m][key]sidechaincompress=threshold=0.03:ratio=8:attack=12:release=160,asplit[b][music];[a][b]amix=inputs=2:normalize=0,alimiter=limit=.9[mix]`,
    ...["mix", "voice", "music"].flatMap((name) => ["-map", `[${name}]`, "-t", `${ad.seconds}`, `work/${name}.wav`])
  );
  const out = `ad-${read}.mp4`;
  ffmpeg("-i", video, "-i", "work/mix.wav", "-map", "0:v", "-map", "1:a", "-af", "loudnorm=I=-14:TP=-1.5", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-shortest", out);
  const over = lines.map(([from, to], n) => Math.round(["voice", "music"].map((name) => decibels("-ss", `${at[n]}`, "-t", `${(to - from) / 100}`, "-i", `work/${name}.wav`)).reduce((a, b) => a - b)));
  console.log(`${out}: the voice is ${over.join(", ")} dB over the music, line by line`);
};

if (command === "read") {
  await reads(Number(rest[0] ?? 12));
} else if (command === "mix") {
  const [video, ...picked] = rest;
  picked.forEach((read) => mix(video, read));
} else {
  throw new Error("Commands: read, mix");
}
