import { spawnSync } from "node:child_process";

// Runs one agent-browser command and returns its data, or throws its own reason.
export const openBrowser = (session) => (args, input) => {
  const { stdout, stderr, error } = spawnSync("agent-browser", ["--session", session, "--json", ...args], { input, encoding: "utf8", maxBuffer: 2 ** 29 });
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
