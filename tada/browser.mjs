import { spawnSync } from "node:child_process";

// Runs one agent-browser command and returns its data, or throws its own reason.
// `steady`: launch args for a browser that draws the same page the same way every time. The graphics card does not.
export const steady = ["--args", "--disable-gpu"];

export const openBrowser = (session, launch = []) => (args, input) => {
  const { stdout, stderr, error } = spawnSync("agent-browser", ["--session", session, ...launch, "--json", ...args], { input, encoding: "utf8", maxBuffer: 2 ** 29 });
  if (error) throw error;
  const answer = stdout.trim() ? JSON.parse(stdout) : { error: stderr };
  if (!answer.success) throw new Error(answer.error);
  return answer.data;
};

export const ffmpeg = (args, timeout) => {
  const { status, stderr, error } = spawnSync("ffmpeg", args, { encoding: "utf8", timeout });
  if (error?.code === "ENOENT") throw new Error("ffmpeg is not installed");
  return { status, stderr };
};
