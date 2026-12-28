// A clean T3 Code with written agents, to film it or an app that works with it: its own home folder and
// port, this computer only, no telemetry. Nothing paid, nothing signed in, and the user's own T3 stays untouched.
// Needs T3_SRC, a folder with the T3 Code source, for its written Claude (.agents/skills/launch-video).
//
//   import { composer, say, startT3 } from "<skill>/stages/t3.mjs";
//   open: async ({ openPage }) => {
//     const t3 = await startT3({ port: 4557, turns, projects: { "Pottery site": { "README.md": "# Pottery" } } });
//     // `channel: undefined`: the full Chromium draws T3's boards zoomed twice.
//     const stage = await openPage({ view, options: { channel: undefined, timezoneId: t3.morning } });
//     await t3.enter(stage.page);
//     const url = await t3.start(stage.page, "Pottery site", "add online booking", "Booking works", "pottery");
//     // Waits for that answer. The last word names the thread for the agents: <var:pottery>, <var:potteryLink>.
//     const phone = await openPage({ view: { height: 780, scale: 3, width: 360 }, options: { hasTouch: true, isMobile: true, timezoneId: t3.morning } });
//     await t3.enter(phone.page);  // a second device, on the same T3
//     return stage;
//   }
//
// `turns`: what the agents answer, found by words in the message:
//   { match: "add online booking", steps: [{ wait: 500 }, { bash: "pnpm test", output: "12 passed", ms: 900 }, { text: "Booking works." }] }
//   { match: '"title"', json: { title: "Online booking", needsRefinement: false } }   names a new thread; put it first
//   `run: true` in a bash step really runs it. An agent that is still at work: { bash: "pnpm dev", ms: 3_600_000 } as its last step.
//   T3's own tools are really called; `t3.setVar("home", t3.ids["Pottery site"])` fills in a name of your own:
//   { tool: "t3_thread_launch", input: { projectId: "<var:home>", title, message }, as: "builder", pick: '(?<="threadId":")[^"]+' }
//   { tool: "t3_thread_send", input: { threadId: "<var:pottery>", message } }   the message needs a turn of its own; a line
//   with the sender comes before it, so no ^ in its `match`
//   { tool: "t3_thread_group", input: { action: "group", threadId: "<var:builder>", group: { id: <a uuid>, name: "Pottery",
//     icon: { kind: "lucide", name: "palette", color: "orange" } } } }   without threadId: the agent's own thread
//   { tool: "html_render", input: { html, title, height } }   a page in the chat, 728 wide. `height` is that of its content.
//     It takes T3's colors: var(--card), var(--border), var(--foreground), var(--muted-foreground), var(--primary), var(--radius)
//   [Pottery](<var:potteryLink>) in a text or a page is a link to that thread.
// A held press on a sidebar row starts a drag, and a pointer resting on a message shows its real time of day.
import cp from "node:child_process";
import fs from "node:fs";
import { chromium } from "../browser.mjs";

const APP = process.env.T3_APP ?? "/Applications/T3 Code (Beta).app/Contents";

/** A zone where it is a little after nine now, so no screen shows the hour of filming. */
const offset = ((((9 - new Date().getUTCHours()) % 24) + 36) % 24) - 12;
const morning = offset === 0 ? "UTC" : `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;

export const composer = (page) => page.getByRole("textbox", { name: /Message|Ask|Plan/i }).first();
/** Types a message and sends it. */
export const say = async (page, text) => {
  await composer(page).click();
  await composer(page).pressSequentially(text);
  await page.keyboard.press("Enter");
};

export const startT3 = async ({ env: more = {}, port, projects, turns }) => {
  const root = `/private/tmp/film-t3-${port}`;
  const ORIGIN = `http://127.0.0.1:${port}`;
  const BASE = `${root}/home/.t3`;
  const env = {
    PATH: `${root}/bin:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOME: `${root}/home`,
    TMPDIR: `${root}/tmp`,
    LANG: "en_US.UTF-8",
    ELECTRON_RUN_AS_NODE: "1",
    DO_NOT_TRACK: "1",
    T3CODE_TELEMETRY_ENABLED: "false",
    T3CODE_ENVIRONMENT_LABEL: "Laptop",
    T3CODE_ENVIRONMENT_MACHINE_KIND: "laptop",
    T3CODE_AUTO_BOOTSTRAP_PROJECT_FROM_CWD: "0",
    GIT_AUTHOR_NAME: "Sam Hollis",
    GIT_AUTHOR_EMAIL: "sam@example.com",
    GIT_COMMITTER_NAME: "Sam Hollis",
    GIT_COMMITTER_EMAIL: "sam@example.com",
    FAKE_CLAUDE_SCRIPT: `${BASE}/claude-script.json`,
    FAKE_CLAUDE_LOG: `${root}/fake-claude.log`,
    FAKE_CLAUDE_VARS: `${root}/vars.json`,
    ...more,
  };

  const t3 = (...args) => [
    `${APP}/MacOS/T3 Code (Beta)`,
    [`${APP}/Resources/app.asar/apps/server/dist/bin.mjs`, ...args, "--base-dir", BASE],
  ];

  const vars = {};
  const setVar = (name, value) => {
    vars[name] = value;
    fs.writeFileSync(`${root}/vars.json`, JSON.stringify(vars));
  };

  if (!process.env.T3_SRC) throw new Error("Set T3_SRC to a folder with the T3 Code source.");
  if (await fetch(ORIGIN).then(() => true, () => false)) throw new Error(`Port ${port} is taken`);
  fs.rmSync(root, { recursive: true, force: true });
  for (const folder of ["home", "bin", "tmp", "projects"]) fs.mkdirSync(`${root}/${folder}`, { recursive: true });
  fs.symlinkSync(process.execPath, `${root}/bin/node`);
  const source = `${process.env.T3_SRC}/.agents/skills/launch-video/scripts`;
  // A copy, so that its processes can be told apart from any other.
  fs.copyFileSync(`${source}/fake-claude.mjs`, `${root}/bin/fake-claude.mjs`);
  fs.chmodSync(`${root}/bin/fake-claude.mjs`, 0o755);
  const { prepareHome } = await import(`${source}/stage-env.mjs`);
  prepareHome(BASE, { label: "Laptop", claude: turns });
  const settings = JSON.parse(fs.readFileSync(`${BASE}/userdata/settings.json`, "utf8"));
  settings.providerInstances.claudeAgent.config.binaryPath = `${root}/bin/fake-claude.mjs`;
  settings.threadGroupsEnabled = true;
  fs.writeFileSync(`${BASE}/userdata/settings.json`, JSON.stringify(settings));
  fs.writeFileSync(`${root}/vars.json`, "{}");

  // html_preview wants its own headless Chrome and would download one. Playwright's is already here.
  const cache = chromium.executablePath().split("/chromium-")[0];
  const shell = fs.readdirSync(cache).filter((name) => name.startsWith("chromium_headless_shell-")).sort().at(-1);
  const binary = fs.globSync(`${cache}/${shell}/*/chrome-headless-shell`)[0];
  const pinned = fs.readFileSync(`${process.env.T3_SRC}/apps/server/src/preview/PreviewBrowser.ts`, "utf8");
  const version = /export const VERSION = "([\d.]+)"/.exec(pinned)[1];
  const slot = `${BASE}/tools/chrome-headless-shell/mac-arm64/${version}`;
  fs.mkdirSync(slot, { recursive: true });
  fs.writeFileSync(`${slot}/chrome-headless-shell`, `#!/bin/sh\nexec '${binary}' "$@"\n`, { mode: 0o755 });

  // Its own process group, so that stopping it also stops the written agents it started.
  const server = cp.spawn(...t3("serve", "--port", String(port), "--host", "127.0.0.1"), {
    env,
    cwd: `${root}/home`,
    detached: true,
    stdio: ["ignore", fs.openSync(`${root}/server.log`, "w"), fs.openSync(`${root}/server.err`, "w")],
  });
  // The tool may end while it runs; the exit below stops it.
  server.unref();
  const stop = () => {
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {}
  };
  process.on("exit", stop);
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));
  for (let i = 0; ; i++) {
    if (await fetch(`${ORIGIN}/.well-known/t3/environment`).then((r) => r.ok, () => false)) break;
    if (i > 80) throw new Error("T3 did not start");
    await new Promise((r) => setTimeout(r, 500));
  }
  const run = (...args) => cp.execFileSync(...t3(...args), { env, cwd: `${root}/home`, encoding: "utf8" });
  const bearer = run("auth", "session", "issue", "--token-only", "--label", "stage").trim();
  const ids = {};
  for (const [title, files] of Object.entries(projects)) {
    const workspaceRoot = `${root}/projects/${title}`;
    for (const [file, content] of Object.entries(files)) {
      fs.mkdirSync(`${workspaceRoot}/${file}`.replace(/\/[^/]*$/, ""), { recursive: true });
      fs.writeFileSync(`${workspaceRoot}/${file}`, content);
    }
    cp.execSync("git init -q -b main && git add -A && git commit -q -m Init", { cwd: workspaceRoot, env });
    ids[title] = crypto.randomUUID();
    const response = await fetch(`${ORIGIN}/api/projects/mutate`, {
      method: "POST",
      headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
      body: JSON.stringify({ type: "project.create", commandId: crypto.randomUUID(), projectId: ids[title], title, workspaceRoot }),
    });
    if (!response.ok) throw new Error(`project ${title}: ${response.status}`);
  }
  /** Opens T3 in this page, signed in to the clean server. Each device is paired on its own. */
  const enter = async (page) => {
    await page.goto(`${ORIGIN}/pair#token=${/token[=:]\s*([\w-]+)/i.exec(run("pair", "--label", "browser"))[1]}`);
    await page.waitForURL((url) => !url.pathname.startsWith("/pair"), { timeout: 30_000 });
  };
  /** Starts a thread through T3's own screen, waits until `done` is on it, and returns its address. */
  const start = async (page, project, text, done, name) => {
    await page.getByRole("button", { name: "New thread" }).first().click();
    // With one project, T3 has nothing to choose.
    if (Object.keys(projects).length > 1) {
      await page.getByRole("option", { name: new RegExp(`^${project}\\b`) }).click();
    }
    await say(page, text);
    await page.getByText(done, { exact: false }).last().waitFor({ timeout: 30_000 });
    await page.waitForURL((url) => url.href.startsWith(ORIGIN) && url.pathname.split("/").length === 3);
    if (name) {
      const [, environment, id] = new URL(page.url()).pathname.split("/");
      setVar(name, id);
      setVar(`${name}Link`, `t3-thread://v2/${environment}/${id}`);
    }
    return page.url();
  };
  return { enter, ids, morning, root, setVar, start, stop };
};
