// Playwright and its Chromium come from a project that has them, so the tool downloads none.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

if (!process.env.PLAYWRIGHT_FROM) {
  throw new Error("Set PLAYWRIGHT_FROM to the absolute path of a folder with @playwright/test installed.");
}
export const { chromium, devices } = createRequire(`${process.env.PLAYWRIGHT_FROM}/package.json`)("@playwright/test");

const contexts = [];
/** Closes every browser that a script opened. */
export const closeAll = () => Promise.all(contexts.map((context) => context.close()));

/** One picture of each open page, for an error before the filming starts. */
export const pictureAll = (folder) =>
  Promise.all(contexts.flatMap((context) => context.pages()).map((page, n) => page.screenshot({ path: `${folder}/failed-${n + 1}.png` }).catch(() => null)));

/** A clean browser, signed in nowhere. Only `hosts` answer: the rest of the internet is a closed port. */
export const openPage = async ({ view, url, time, hosts = [], options = {} }) => {
  const isPhone = view.height > view.width;
  const context = await chromium.launchPersistentContext("", {
    args: [`--host-resolver-rules=MAP * 127.0.0.1:9, ${["localhost", "127.0.0.1", ...hosts].map((host) => `EXCLUDE ${host}`).join(", ")}`],
    channel: "chromium",
    colorScheme: "light",
    deviceScaleFactor: view.scale,
    hasTouch: isPhone,
    headless: true,
    isMobile: isPhone,
    // Some apps look at this to know that they are on a phone.
    ...(isPhone && { userAgent: devices["Pixel 7"].userAgent }),
    viewport: { height: view.height, width: view.width },
    ...options,
  });
  contexts.push(context);
  const [page] = context.pages();
  page.setDefaultTimeout(10_000);
  // Before the app loads, or its timers stay out of reach.
  if (time) {
    await page.clock.install({ time });
  }
  if (url) {
    await page.goto(url);
  }
  return { close: () => context.close(), context, page };
};

/** Starts the app's server, waits until `url` answers, and stops it when the tool ends. */
export const serve = async (command, { cwd, env, url }) => {
  const isUp = () => fetch(url).then(() => true, () => false);
  if (await isUp()) {
    throw new Error(`Something already runs on ${url}. Use another port.`);
  }
  // A group of its own, so that what the command starts also stops.
  const server = spawn(command, { cwd, detached: true, env: { ...process.env, ...env }, shell: true, stdio: ["ignore", "ignore", "inherit"] });
  // Or the tool waits for it and never ends.
  server.unref();
  process.on("exit", () => {
    try {
      process.kill(-server.pid);
    } catch {
      // It stopped by itself.
    }
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => process.exit(1));
  }
  for (const end = Date.now() + 60_000; Date.now() < end; ) {
    if (await isUp()) {
      return;
    }
    if (server.exitCode !== null) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`${command} did not answer on ${url}`);
};
