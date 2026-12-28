// Runs the steps of a script and saves one picture per video frame of action, paced to the spoken lines.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { pictureAll } from "./browser.mjs";

export const FPS = 30;
/** The voice starts this many frames into a step, and the step goes on for this many after it. */
export const LEAD = 6;
const GAP = 12;
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
/** The length of a step without any action. */
export const lengthOf = (seconds) => LEAD + Math.ceil(seconds * FPS) + GAP;

/** `again`: the numbers of the steps to film again. The others keep their pictures, if there are any. Without it, all are filmed. */
export const record = async (script, spoken, open, out, again) => {
  const file = `${out}/recording.json`;
  const last = again && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { frames: [], pictures: 0, steps: [] };
  if (!again) {
    rmSync(out, { force: true, recursive: true });
  }
  mkdirSync(out, { recursive: true });
  const stage = await open().catch(async (error) => {
    await pictureAll(out);
    throw error;
  });
  /** The pictures, and for each video frame which ones it shows and where the pointer is. */
  let { pictures } = last;
  const frames = [];
  /** The sizes of the pages that are on screen together, for each cut. */
  const scenes = [];
  const steps = [];
  const mouse = {};
  let isDown = false;
  let isDragging = false;
  let isTouch;
  let page;
  let pages;
  let session;
  let step;
  /** Everything that could be read during the step, also in between and outside the zoom. */
  let words;
  /** The earlier filming of this step. Its actions still run, for the steps after it, but without pictures. */
  let kept;

  /** After each step, so that a later one that fails costs only itself. */
  const save = () => writeFileSync(file, JSON.stringify({ frames, pictures, scenes, steps }));

  /** The same pictures, at their new place in the video. */
  const keep = (old, first) => {
    const later = frames.length - old.from;
    const scene = first - old.first;
    frames.push(...last.frames.slice(old.from, old.to).map((frame) => ({ ...frame, scene: frame.scene + scene })));
    return { ...old, first, from: old.from + later, to: old.to + later, ...(old.box && { scene: old.scene + scene, zoomFrom: old.zoomFrom + later }), ...(old.still !== undefined && { still: old.still + later }) };
  };

  /** The box around everything that the zoom target matches, or nothing while it is not there. */
  const measure = async () => {
    if (typeof step.zoom === "function") {
      return step.zoom(page);
    }
    const boxes = (
      await page.locator(step.zoom).evaluateAll((all) =>
        all.filter((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((element) => {
          const { bottom, left, right, top } = element.getBoundingClientRect();
          return { bottom, left, right, top };
        })
      )
    ).filter(({ bottom, left, right, top }) => right > left && bottom > top);
    return boxes.length > 0
      ? {
          bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
          left: Math.min(...boxes.map(({ left }) => left)),
          right: Math.max(...boxes.map(({ right }) => right)),
          top: Math.min(...boxes.map(({ top }) => top)),
        }
      : null;
  };
  /** Each visible line of text and where it is, to find what the zoom cuts. */
  const readTexts = (from = page) =>
    from.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const all = [];
      while (walker.nextNode()) {
        range.selectNodeContents(walker.currentNode);
        for (const { bottom, left, right, top } of range.getClientRects()) {
          if (right > left && walker.currentNode.parentElement.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))) {
            all.push({ bottom, left, right, text: walker.currentNode.data.trim(), top });
          }
        }
      }
      return all;
    });
  /** Saves the page as it is now, for `count` video frames. */
  const snap = async (count = 1, extra = {}) => {
    if (kept) {
      return;
    }
    const images = pages.map(() => `${String((pictures += 1)).padStart(4, "0")}.png`);
    await Promise.all(pages.map((each, index) => each.screenshot({ caret: "initial", path: `${out}/${images[index]}` })));
    for (const each of pages) {
      for (const { text } of await readTexts(each)) {
        words.add(text);
      }
    }
    const scene = scenes.length - 1;
    const box = step?.zoom && pages.length === 1 ? await measure() : null;
    if (box) {
      // A place on one page says nothing about the next.
      if (step.scene !== scene) {
        step.scene = scene;
        step.zoomFrom = frames.length;
      }
      step.box = box;
    }
    for (let index = 0; index < count; index += 1) {
      frames.push({ images, isDown, scene, ...mouse, ...(index === 0 && extra) });
    }
  };
  /** Shows the last picture again. */
  const snapSame = (count, at = {}) => {
    for (let index = 0; index < count; index += 1) {
      frames.push({ ...frames.at(-1), ...at });
    }
  };
  const move = async (x, y, count = 20) => {
    const from = { ...mouse };
    for (let index = 1; index <= count; index += 1) {
      const t = ease(index / count);
      mouse.x = from.x + (x - from.x) * t;
      mouse.y = from.y + (y - from.y) * t;
      if (!isTouch) {
        await page.mouse.move(mouse.x, mouse.y);
      }
      // The pointer is drawn later, so the page needs a picture only now and then. A drag moves the page itself.
      if (kept || (!isDragging && index % 4 !== 1 && index !== count)) {
        snapSame(kept ? 0 : 1, { isDown, ...mouse });
      } else {
        await snap();
      }
    }
  };
  /** What an action can do. Real waiting costs no video time: only `snap`, `hold` and the moves do. */
  const act = {
    /** Moves to an element and presses it. `at` is the place in it, from 0 to 1. */
    click: async (locator, { at = [0.5, 0.5], count } = {}) => {
      const { height, width, x, y } = await locator.boundingBox();
      await move(x + width * at[0], y + height * at[1], count);
      isDown = true;
      // The picture comes first: an app can take a press that waits for it as the start of a drag.
      await snap(4, { press: true });
      await (isTouch ? page.touchscreen.tap(mouse.x, mouse.y) : page.mouse.click(mouse.x, mouse.y));
      isDown = false;
      await sleep(400);
      await snap(4);
    },
    drag: async (from, to, count = 24) => {
      await move(...from);
      await page.mouse.down();
      isDragging = true;
      await snap(3, { press: true });
      await move(...to, count);
      await page.mouse.up();
      isDragging = false;
      await sleep(300);
      await snap(4);
    },
    hold: (seconds) => snap(Math.round(seconds * FPS)),
    /** The contact sheet shows this step as it is now, and not as it ends. */
    mark: async () => {
      if (kept) {
        return;
      }
      // A page shown just now has no picture yet.
      await snap();
      step.still = frames.length - 1;
      step.texts = await readTexts();
    },
    move,
    /** Stops the app's own timers where they are, until `page.clock.resume()`. */
    pause: async () => {
      if (await page.evaluate(() => String(setTimeout).includes("[native code]"))) {
        throw new Error("Give `time` to the script or to openPage, or the app's timers can't be paused.");
      }
      // A little ahead, because the clock goes on while this call is on its way.
      await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 500);
    },
    /** Films real time, for something that moves by itself. */
    play: async (seconds) => {
      if (kept) {
        await sleep(seconds * 1000);
        return;
      }
      const start = Date.now();
      const first = frames.length;
      while (frames.length - first < seconds * FPS) {
        await snap();
        await snapSame(Math.min(Math.floor(((Date.now() - start) / 1000) * FPS), Math.round(seconds * FPS)) - (frames.length - first));
      }
    },
    press: async (key) => {
      await page.keyboard.press(key);
      await sleep(400);
      await snap(4);
    },
    scroll: async (to, count = 40) => {
      const from = await page.evaluate(() => scrollY);
      for (let index = 1; index <= count; index += 1) {
        await page.evaluate((y) => scrollTo({ behavior: "instant", top: y }), from + (to - from) * ease(index / count));
        await snap();
      }
    },
    sleep,
    snap,
    stage,
    /** A finger moves an element by [x, y] points, only on a touch screen. */
    swipe: async (locator, [dx, dy], { at = [0.5, 0.5], count = 24 } = {}) => {
      const { height, width, x, y } = await locator.boundingBox();
      await move(x + width * at[0], y + height * at[1], 12);
      const from = { ...mouse };
      const touch = (type) =>
        session.send("Input.dispatchTouchEvent", { touchPoints: type === "touchEnd" ? [] : [{ ...mouse }], type });
      isDown = true;
      await touch("touchStart");
      await snap(3);
      for (let index = 1; index <= count; index += 1) {
        mouse.x = from.x + dx * ease(index / count);
        mouse.y = from.y + dy * ease(index / count);
        await touch("touchMove");
        await snap();
      }
      await touch("touchEnd");
      isDown = false;
      await act.play(0.5);
    },
    type: async (text) => {
      for (const letter of text) {
        await page.keyboard.type(letter);
        await snap(2);
      }
    },
    /** Holds until the voice is this far into its line, from 0 to 1. */
    until: async (share) => {
      if (kept) {
        return;
      }
      const left = step.from + LEAD + Math.round(step.seconds * FPS * share) - frames.length;
      if (left > 0) {
        await snap(left);
      }
    },
    /** Shows another page from here on, in the layout of its size, or several side by side. */
    use: async (...next) => {
      const before = page?.viewportSize();
      pages = next;
      [page] = next;
      act.page = page;
      const { height, width } = page.viewportSize();
      isTouch = height > width || (await page.evaluate(() => navigator.maxTouchPoints > 0));
      if (before?.height !== height || before.width !== width) {
        Object.assign(mouse, { x: width * 0.62, y: height * 0.7 });
      }
      scenes.push(await Promise.all(next.map(async (each) => ({ ...each.viewportSize(), scale: await each.evaluate(() => devicePixelRatio), isTouch }))));
      session = await page.context().newCDPSession(page);
      for (const each of next) {
        await each.bringToFront();
      }
      if (!isTouch) {
        await page.mouse.move(mouse.x, mouse.y);
      }
    },
  };

  try {
    await act.use(stage.page);
    for (const [index, { act: run = () => null, rest = 0, say, zoom }] of script.steps.entries()) {
      const { path, seconds } = spoken[index];
      step = { audio: path, from: frames.length, say, seconds, zoom };
      steps.push(step);
      words = new Set();
      kept = again?.includes(index + 1) ? undefined : last.steps.find((other) => other.say === say && other.seconds === seconds);
      const first = scenes.length - 1;
      await run(act);
      if (kept) {
        steps.splice(-1, 1, keep(kept, first));
        save();
        console.log(`step ${index + 1}: kept`);
        continue;
      }
      step.first = first;
      const left = Math.max(step.from + lengthOf(seconds) - frames.length, 1) + Math.round(rest * FPS);
      await snap(left);
      step.to = frames.length;
      step.texts ??= await readTexts();
      step.words = [...words];
      console.log(`step ${index + 1}: ${((step.to - step.from) / FPS).toFixed(1)} s, line ${seconds.toFixed(1)} s, zoom ${step.box ? "ok" : (zoom ?? "none")}`);
      if (zoom && !step.box) {
        throw new Error(`Nothing to zoom to: ${zoom}`);
      }
      save();
    }
  } catch (error) {
    await page?.screenshot({ path: `${out}/failed.png` });
    if (steps.length > 0) {
      const failed = steps.pop();
      frames.length = failed.from;
      const done = steps.length + 1;
      // The later ones too, from the filming before this one.
      steps.push(...last.steps.filter(({ say }) => ![...steps, failed].some((other) => other.say === say)).map((old) => keep(old, old.first)));
      save();
      console.log(`Step ${done} failed. The others are kept: repair it, then add ${done} to the command.`);
    }
    throw error;
  } finally {
    await stage.close();
  }
};
