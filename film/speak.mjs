// Speaks lines with Kokoro-82M, on this computer. Saves each line once, by its text and voice.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

/** The voice and its model are big, so they stay out of the skill. */
export const HOME = process.env.FILM_HOME ?? `${homedir()}/.film`;
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";

/** Runs as a process of its own: the voice crashes Node when it stops, and hides the errors of others. */
if (import.meta.main && process.argv[2].startsWith("{")) {
  if (!existsSync(`${HOME}/node_modules/kokoro-js`)) {
    console.error(`No voice in ${HOME}. Do the setup in SKILL.md first.`);
    process.exit(1);
  }
  const { missing, speed, voice } = JSON.parse(process.argv[2]);
  const { resolve } = createRequire(`${HOME}/package.json`);
  const load = async (name) => {
    const all = await import(pathToFileURL(resolve(name)).href);
    return all.default ?? all;
  };
  const { env } = await load("@huggingface/transformers");
  env.cacheDir = `${HOME}/models/`;
  const { KokoroTTS } = await load("kokoro-js");
  const tts = await KokoroTTS.from_pretrained(MODEL, { device: "cpu", dtype: "fp32" });
  for (const { path, text } of missing) {
    await (await tts.generate(text, { speed, voice })).save(path);
  }
  // Without this, Node crashes when it stops.
  await tts.model.dispose();
}

/** Returns { path, seconds } for each line. */
export const speak = (lines, folder, { speed = 1, voice = "af_heart" } = {}) => {
  mkdirSync(folder, { recursive: true });
  const files = lines.map((text) => ({
    path: `${folder}/${createHash("sha256").update(JSON.stringify([text, speed, voice])).digest("hex").slice(0, 12)}.wav`,
    text,
  }));
  const missing = files.filter(({ path }) => !existsSync(path));
  if (missing.length > 0) {
    execFileSync(process.execPath, [import.meta.filename, JSON.stringify({ missing, speed, voice })], { stdio: "inherit" });
  }
  // Kokoro saves 32-bit float at 24 kHz, in one channel, after a header of 44 bytes.
  return files.map(({ path }) => ({ path, seconds: (readFileSync(path).length - 44) / 4 / 24_000 }));
};

// node speak.mjs <folder> [--voice <name>] "First line." "Second line."
if (import.meta.main && !process.argv[2].startsWith("{")) {
  const { positionals: [folder, ...lines], values } = parseArgs({ allowPositionals: true, options: { voice: { type: "string" } } });
  for (const [n, { path, seconds }] of speak(lines, folder, values).entries()) {
    console.log(`${seconds.toFixed(2)} s ${path}: ${lines[n]}`);
  }
}
