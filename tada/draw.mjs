// node draw.mjs <spec.json>...   Draws <spec>.png and its dark twin <spec>.on-dark.png from the saved captures. Needs no running app.
import { spawn } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { openBrowser, steady } from "./browser.mjs";
import { readInk } from "./ink.mjs";
import lookOf, { fontsOf, rough, wave } from "./look.mjs";

const session = `tada-draw-${process.pid}`;
const run = openBrowser(session, steady);
const browser = (...args) => run(args);

function load(file) {
  const base = resolve(file).replace(/\.json$/, "");
  const spec = JSON.parse(readFileSync(file, "utf8"));
  const look = lookOf(spec, file);
  if (Object.values(spec.shots).filter((s) => s.claim).length !== (spec.claim ? 0 : Object.keys(spec.shots).length)) throw new Error(`${file} needs one claim, or one on every shot`);
  const shots = Object.entries(spec.shots).map(([name, shot]) => {
    if (shot.claim && shot.label) throw new Error(`"${name}" shows its claim instead of a label: give one`);
    const { boxes, gaps = [], viewport } = JSON.parse(readFileSync(`${base}.${name}.boxes.json`, "utf8"));
    const box = (locator) => {
      if (!boxes[locator]) throw new Error(`"${locator}" changed since the capture of "${name}", capture it again`);
      return boxes[locator];
    };
    const c = box(shot.crop);
    const pad = shot.pad ?? look.pad;
    const x = Math.max(0, c.x - pad);
    const y = Math.max(0, c.y - pad);
    const crop = { x, y, w: Math.min(viewport.w, c.x + c.w + pad) - x, h: Math.min(viewport.h, c.y + c.h + pad) - y };
    const notes = (shot.notes ?? []).map((n) => {
      const b = box(n.at);
      if (Math.max(crop.x - b.x, crop.y - b.y, b.x + b.w - crop.x - crop.w, b.y + b.h - crop.y - crop.h) > 0.5) throw new Error(`"${n.at}" is outside the crop of "${name}"`);
      return { n: n.n, text: n.text, box: b };
    });
    if (look.clean && (notes.length || shot.gaps?.length)) throw new Error(`"${name}" is drawn clean: drop its notes and gaps, or the clean look`);
    if (!shot.dim && notes.some((n) => !n.text)) throw new Error(`a note in "${name}" has no text, so nothing would show`);
    if (shot.dim && !notes.length) throw new Error(`"${name}" is dimmed but marks nothing`);
    const marks = (shot.gaps ?? []).map((g) => {
      const saved = gaps.find((s) => JSON.stringify(s.of) === JSON.stringify(g));
      if (!saved) throw new Error(`the gaps changed since the capture of "${name}", capture it again`);
      return { inner: "padding" in g, sides: saved.marks };
    });
    const texts = notes.filter((n) => n.text).sort((a, b) => (a.box.y < b.box.y + b.box.h && b.box.y < a.box.y + a.box.h ? a.box.x - b.box.x : a.box.y - b.box.y)); // a row reads left to right
    const free = texts.map((_, i) => i + 1).filter((i) => !texts.some((n) => n.n === i));
    for (const n of texts) n.n = texts.length > 1 ? (n.n ?? free.shift()) : undefined; // one note needs no number
    if (texts.length > 1 && new Set(texts.map((n) => n.n)).size < texts.length) throw new Error(`two notes in "${name}" have the same number`);
    return { name, dim: shot.dim, claim: shot.claim, label: shot.label ?? name[0].toUpperCase() + name.slice(1), viewport, crop, notes, marks, src: `data:image/png;base64,${readFileSync(`${base}.${name}.png`, "base64")}` };
  });
  if (shots.some((s) => s.marks.length) && shots.some((s) => s.crop.w > look.width - 2 * look.edge)) throw new Error(`a measured gap must show at its real size: crop to ${look.width - 2 * look.edge - 2 * look.pad}px or narrower`);
  if (!spec.claim && shots.length !== 2) throw new Error("only a pair of shots can have a claim each");
  if (spec.claim && new Set(shots.map((s) => s.viewport.w)).size > 1) throw new Error("shots have different viewport widths, so the scales would differ");
  return { base, claim: spec.claim, shots, look };
}

// Runs in the page that becomes the picture.
async function layout({ claim, shots, look }) {
  await Promise.all([...document.fonts].map((f) => f.load()));
  const add = (parent, tag, cls, text = "") => {
    const e = parent.appendChild(document.createElement(tag));
    e.className = cls;
    e.textContent = text;
    return e;
  };
  const svg = (parent, tag, attrs) => {
    const e = parent.appendChild(document.createElementNS("http://www.w3.org/2000/svg", tag));
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const widest = Math.max(...shots.map((s) => s.crop.w));
  const zoomFor = (columns) => Math.min(1, (look.width - 2 * look.edge - look.shotGap * (columns - 1)) / (columns * widest));
  const fits = (columns) => zoomFor(columns) >= (shots.some((s) => s.marks.length) ? 1 : look.minZoom);
  const columns = shots.map((_, i) => shots.length - i).find(fits) ?? 1;
  const zoom = zoomFor(columns);
  for (const s of shots) {
    for (const box of [s.crop, s.viewport, ...s.notes.map((n) => n.box)]) for (const k in box) box[k] *= zoom;
  }
  // Room that is blank at the bottom of every shot proves nothing: cut it, the same in each.
  const tails = await Promise.all(shots.map(async (s) => {
    const img = Object.assign(new Image(), { src: s.src });
    await img.decode();
    const ink = readInk(img, s);
    const used = Math.max(0, ...[...s.notes.map((n) => n.box), ...s.marks.flatMap((m) => m.sides)].map((b) => b.y + b.h - s.crop.y));
    let end = Math.floor(s.crop.h);
    while (end > used && !ink.any({ x: 0, y: end - 4, w: s.crop.w, h: 4 }, 0, 0)) end -= 4;
    return s.crop.h - end;
  }));
  const cut = Math.min(...tails) - look.tail;
  if (cut > 0) for (const s of shots) s.crop.h -= cut;
  if (claim) add(document.body, "h1", "", claim);
  document.body.className = !claim ? "claims" : shots.length === 1 && fits(2) ? "lone" : ""; // lone: narrow enough for a neighbour, but has none
  const main = add(document.body, "main", "");
  main.style.gridTemplateColumns = `repeat(${columns}, ${claim ? "max-content" : "1fr"})`;

  for (const [i, s] of shots.entries()) {
    const section = add(main, "section", s.name === "before" ? "quiet" : "");
    if (claim) section.style.width = `${s.crop.w}px`; // so a long label wraps
    if (s.claim) add(section, "h1", "", s.claim);
    else if (shots.length > 1) add(section, "div", "tag", s.label);
    const frame = add(section, "div", "frame");
    Object.assign(frame.style, { width: `${s.crop.w}px`, height: `${s.crop.h}px` });
    const app = add(frame, "div", "app");
    const img = add(app, "img", "");
    img.src = s.src;
    Object.assign(img.style, { width: `${s.viewport.w}px`, left: `${-s.crop.x}px`, top: `${-s.crop.y}px` });
    await img.decode();

    for (const n of s.notes) {
      const [x, y] = [n.box.x - s.crop.x - look.lit, n.box.y - s.crop.y - look.lit].map((v) => Math.max(1, v)); // inside the frame, or its pointer is cut
      n.lit = { x, y, w: Math.min(s.crop.w - 1, n.box.x - s.crop.x + n.box.w + look.lit) - x, h: Math.min(s.crop.h - 1, n.box.y - s.crop.y + n.box.h + look.lit) - y };
    }
    const ink = readInk(img, s);
    s.dark = ink.dark;
    if (s.dim) {
      const board = svg(app, "svg", { width: s.crop.w, height: s.crop.h });
      const mask = svg(board, "mask", { id: `lit${i}` });
      svg(mask, "rect", { width: "100%", height: "100%", fill: "#fff" });
      for (const { lit } of s.notes) svg(mask, "rect", { x: lit.x, y: lit.y, width: lit.w, height: lit.h, rx: 8, fill: "#000" });
      svg(board, "rect", { width: "100%", height: "100%", fill: "#0d0f14", opacity: ink.dark ? look.dimDark : look.dim, mask: `url(#lit${i})` });
    }

    const blocked = measure(frame, app, s, ink);
    const notes = s.notes.filter((n) => n.text).sort((a, b) => a.box.y - b.box.y);
    for (const n of notes) {
      n.label = add(frame, "p", "label");
      if (n.n) add(n.label, "b", "", n.n);
      add(n.label, "span", "", n.text);
    }
    // One on an icon in a small button may only fit without a pointer.
    const strict = placeAll(notes, s, blocked, ink, true);
    const placed = strict.stuck ? placeAll(notes, s, blocked, ink, false) : strict;
    if (placed.stuck) throw new Error(`no blank room near "${placed.stuck.text}" in "${s.name}": shorten the note, or pick a smaller target or a larger crop`);
    for (const { label, spot } of placed.spots) {
      Object.assign(label.style, { left: `${spot.x}px`, top: `${spot.y}px`, width: `${spot.w}px` });
      bubble(label, spot);
    }
  }
  return { h: document.body.offsetHeight, zoom, dark: shots.some((s) => s.dark) };

  // Fills every measured gap and writes its size in it, or beside it when it is too small.
  function measure(frame, app, s, ink) {
    const rects = s.marks.flatMap(({ inner, sides }) => sides.map((m) => ({ ...m, inner, of: sides, x: m.x - s.crop.x, y: m.y - s.crop.y })));
    const taken = [];
    if (!rects.length) return taken;
    const board = svg(app, "svg", { width: s.crop.w, height: s.crop.h });
    for (const r of rects) svg(board, "rect", { class: `gap ${r.inner ? "inner" : ""}`, x: r.x, y: r.y, width: r.w, height: r.h });
    for (const r of rects) {
      if (rects.find((o) => o.of === r.of && o.px === r.px) !== r) continue; // equal sides need one number
      const inner = r.inner ? "inner" : "";
      const label = add(frame, "p", `size ${inner}`);
      add(label, "span", "", `${r.px}px`);
      const { width: w, height: h } = label.getBoundingClientRect();
      const middle = { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
      const fits = r.w >= w + 4 && r.h >= h && [...rects.filter((o) => !holds(o, r)), ...taken].every((o) => apart(middle, o, 0));
      const spot = fits ? middle : place(label, r, [...rects.filter((o) => o !== r), ...taken], ink, s.crop, 14);
      if (!spot) throw new Error(`no blank room beside the ${r.px}px gap in "${s.name}": use a larger crop`);
      Object.assign(label.style, { left: `${spot.x}px`, top: `${spot.y}px`, width: `${spot.w}px` });
      const near = (from, size, at) => Math.min(from + size, Math.max(from, at));
      const [cx, cy] = [spot.x + spot.w / 2, spot.y + spot.h / 2];
      svg(board, "line", { class: `lead ${inner}`, x1: cx, y1: cy, x2: near(r.x, r.w, cx), y2: near(r.y, r.h, cy) });
      taken.push(spot);
    }
    return [...taken, ...rects];
  }

  // Notes close together may only fit when another one goes first: start again with the stuck one in front.
  // Strict: every note has a pointer, or lies inside its target. Else one may sit right beside it.
  function placeAll(notes, s, blocked, ink, strict, tried = []) {
    const spots = [];
    for (const n of notes) {
      const taken = [...s.notes.filter((o) => o !== n).map((o) => o.lit), ...blocked, ...spots.flatMap((p) => [p.spot, p.spot.tail?.box ?? []].flat())];
      const spot = place(n.label, n.lit, taken, ink, s.crop, look.pointer, look.reach, true) ?? (strict ? undefined : place(n.label, n.lit, taken, ink, s.crop, look.labelGap, 24));
      if (!spot) {
        const next = [n, ...notes.filter((o) => o !== n)];
        return tried.length > 20 || [notes, ...tried].some((t) => t.every((o, i) => o === next[i])) ? { stuck: n } : placeAll(next, s, blocked, ink, strict, [notes, ...tried]);
      }
      if (!holds(n.lit, spot)) spot.tail ??= pointer(spot, n.lit); // or nothing would show what it marks
      spots.push({ label: n.label, spot });
    }
    return { spots };
  }

  // One shape of the label and its pointer, with one line round both. Inside its target a label needs none.
  function bubble(label, { x, y, w, h, tail }) {
    const board = svg(label, "svg", { width: w, height: h });
    for (const cls of ["halo", ""]) {
      svg(board, "rect", { class: cls, width: w, height: h, rx: look.plain ? 7 : 9 });
      if (tail) svg(board, "polygon", { class: cls, points: tail.points.map(([px, py]) => `${px - x},${py - y}`).join(" ") });
      if (tail && look.plain) svg(board, "circle", { class: cls, r: 3.5, cx: tail.tip.x - x, cy: tail.tip.y - y });
    }
  }

  // From the nearest edge of a label to its target, or nothing when it lies off a corner.
  function pointer({ x, y, w, h }, lit) {
    const [dx, dy] = [Math.max(lit.x - x - w, x - lit.x - lit.w), Math.max(lit.y - y - h, y - lit.y - lit.h)];
    if (Math.min(dx, dy) > 40) return;
    const flat = dx > dy;
    const near = (v, low, high) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, v)));
    const after = flat ? x > lit.x : y > lit.y; // right of the target, or below it
    const tip = flat ? { x: after ? lit.x + lit.w : lit.x, y: near(y + h / 2, lit.y + 8, lit.y + lit.h - 8) } : { x: near(x + 24, lit.x + 12, lit.x + lit.w - 12), y: after ? lit.y + lit.h : lit.y };
    const root = flat ? { x: after ? x : x + w, y: near(tip.y, y + 14, y + h - 14) } : { x: near(tip.x, x + 18, x + w - 18), y: after ? y : y + h };
    const box = { x: Math.min(tip.x, root.x - (flat ? 0 : 7)), y: Math.min(tip.y, root.y - (flat ? 7 : 0)) };
    box.w = Math.max(tip.x, root.x + (flat ? 0 : 7)) - box.x;
    box.h = Math.max(tip.y, root.y + (flat ? 7 : 0)) - box.y;
    const length = Math.hypot(tip.x - root.x, tip.y - root.y);
    const inward = after ? 4 : -4;
    const [thin, wide] = look.plain ? [0.75, 0.75] : length < 40 ? [0, 7] : [1.25, 1.25]; // far away, a line
    const side = (p, half, into = 0) => (flat ? [p.x + into, p.y + half] : [p.x + half, p.y + into]);
    return { length, tip, points: [side(tip, -thin), side(tip, thin), side(root, wide, inward), side(root, -wide, inward)], box };
  }

  // One target or gap may lie in another.
  function holds(o, r) {
    return o.x <= r.x && o.y <= r.y && o.x + o.w >= r.x + r.w && o.y + o.h >= r.y + r.h;
  }

  function apart(a, b, gap) {
    return a.x >= b.x + b.w + gap || b.x >= a.x + a.w + gap || a.y >= b.y + b.h + gap || b.y >= a.y + a.h + gap;
  }

  // The best spot that covers no text, icon, other target or label: at the right of the
  // target's first free line, else beside it, at most `reach` away.
  function place(label, lit, blocked, ink, crop, gap, reach = Infinity, points = false) {
    const words = document.createRange();
    words.selectNodeContents(label.lastChild);
    let best;
    for (const limit of [1, 0.75, 0.55, 0.4].map((part) => part * look.labelWidth)) {
      label.style.width = "";
      label.style.maxWidth = `${limit}px`;
      const box = label.getBoundingClientRect();
      const w = Math.ceil(box.width - label.lastChild.getBoundingClientRect().width + words.getBoundingClientRect().width) + 1;
      const h = box.height;
      for (let y = 2; y <= crop.h - h - 2; y += 2) {
        for (let x = 2; x <= crop.w - w - 2; x += 2) {
          const r = { x, y, w, h };
          const [left, right, top, bottom] = [x - lit.x, lit.x + lit.w - x - w, y - lit.y, lit.y + lit.h - y - h];
          const inside = Math.min(left, right, top, bottom) >= look.labelGap;
          if (!inside && !apart(r, lit, gap)) continue;
          const tail = points && !inside ? pointer(r, lit) : undefined;
          const away = Math.hypot(Math.max(-left - w, -right - w, 0), Math.max(-top - h, -bottom - h, 0));
          if ((points && !inside && !tail) || away > reach) continue;
          const beside = right < 0 && -right > w ? 0 : 8;
          const cost =
            (look.labelWidth - limit) * 0.3 +
            (inside
              ? top * 0.5 + right * 0.2
              : 20 + away + (beside ? Math.abs(left) * 0.3 : Math.abs(top - bottom) / 2) + beside);
          if (cost >= best?.cost || blocked.some((b) => !apart(r, b, 4)) || ink.text(r, 4, 4)) continue;
          if (tail && (blocked.some((b) => !apart(tail.box, b, 1) && !holds(b, lit)) || ink.text(tail.box, 2, 2))) continue;
          const total = cost + (tail?.length ?? 0) * 0.5 + (ink.text(r, 10, 5) ? 30 : 0) + (ink.any(r, 3, 3) ? 40 : 0);
          if (!(total >= best?.cost)) best = { ...r, tail, cost: total };
        }
      }
    }
    label.style.maxWidth = "none";
    return best;
  }
}

const shade = (shadow) => shadow.map(([down, blur, colour]) => `0 ${down}px ${blur}px ${colour}`);
const underline = (look) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${wave.width}" height="${wave.height}" fill="none" stroke="${look.underline}" stroke-width="${wave.line}" stroke-linecap="round"><path d="${wave.path}"/></svg>`)}")`;
const paper = ({ paper, ink, edgeLine, shadow }) => `--paper:${paper};--ink:${ink};--under:${[`0 0 0 1px ${edgeLine}`, ...shade(shadow)]}`;
const named = ({ back, text, line, lineWidth, shadow, tilt = 0, dot }) => `--back:${back};--text:${text};--line:${line};--line-width:${lineWidth};--lift:${shade([shadow])};--tilt:${tilt}deg;--dot:${dot}`;

const straight = (look) => `
h1{font-weight:600;letter-spacing:-.035em;margin-bottom:22px}h1::after{display:none}
.tag,.label{font-family:"${look.noteFamily}",${look.family},monospace;font-weight:500;letter-spacing:-.02em}
.tag{display:flex;align-items:center;gap:8px;width:100%;margin-bottom:16px;padding:0 0 9px;border-bottom:1px solid color-mix(in srgb,var(--ink) 16%,transparent);border-radius:0;background:none;color:var(--ink);font-size:12.5px;line-height:20px}
.quiet .tag{color:color-mix(in srgb,var(--ink) 62%,transparent)}
body:has(.quiet) .tag::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:var(--dot)}
.label{padding:6px 11px;font-size:12px}.label svg{filter:drop-shadow(var(--lift))}
body:not(:has(.quiet)) .label circle{display:none}`;

const css = (look) => `
*{box-sizing:border-box;margin:0}
html{min-height:100vh;${paper(look)}}html.night{${paper({ ...look, ...look.night })}}html.night.dim{${paper({ ...look, ...look.night, edgeLine: "rgb(255 255 255/.14)" })}}
body{width:${look.width}px;padding:28px ${look.edge}px ${look.edge}px;background:var(--paper);color:var(--ink);font:500 ${look.text}px/1.35 ${look.family},system-ui;-webkit-font-smoothing:antialiased}
h1{font-size:${look.title}px;line-height:1.3;font-weight:700;letter-spacing:-.01em;margin-bottom:20px;text-wrap:balance}
h1::after{content:"";display:block;width:${wave.width}px;height:${wave.height}px;margin-top:2px;background:${underline(look)}}body:not(:has(.quiet)) h1::after{display:none}
main{display:grid;align-items:start;gap:${look.shotGap}px}
.lone h1{text-align:center}.lone h1::after{margin-inline:auto}.lone main{justify-content:center}
.claims section{display:grid;grid-row:span 2;grid-template-rows:subgrid;row-gap:0}
section{${named(look.after)}}.quiet{${named(look.before)}}
.tag{width:fit-content;margin-bottom:14px;padding:3px 10px;border-radius:2px;font-size:16px;line-height:22px;font-weight:700;background:var(--back);color:var(--text);transform:rotate(var(--tilt))}
.frame{position:relative;border-radius:12px;box-shadow:var(--under)}
.app{position:absolute;inset:0;overflow:clip;border-radius:12px}.app>*{position:absolute;max-width:none}.app>svg{inset:0}
.frame{--size:${look.gap}}.inner{--size:${look.padding}}
.gap{fill:var(--size);fill-opacity:.28}.lead{stroke:var(--size);stroke-width:1.5}
.size{position:absolute;padding:0 5px;border-radius:5px;background:var(--size);color:#fff;font-size:${look.measureText}px;line-height:18px;font-weight:650;text-align:center}
.label{position:absolute;display:flex;align-items:center;gap:8px;padding:5px 11px;color:var(--text);font-weight:600;isolation:isolate}
.label svg{position:absolute;inset:0;z-index:-1;overflow:visible;fill:var(--back);filter:url(#rough) drop-shadow(var(--lift))}.halo{stroke:var(--line);stroke-width:var(--line-width);stroke-linejoin:round}
.label b{flex:none;margin-left:-5px;width:20px;height:20px;border-radius:50%;background:#23211f;color:#fff;font-size:12px;font-weight:750;display:grid;place-items:center}
.label span{text-wrap:balance}
${look.clean ? ".frame,.app{border-radius:0}" : ""}${look.plain ? straight(look) : ""}`;

// Starts the browser `draw` will use while the caller does something else. Gives back how to close it unused.
export const warm = () =>
  new Promise((done) => {
    spawn("agent-browser", ["--session", session, ...steady, "open", "about:blank"], { stdio: "ignore" }).on("error", () => done()).on("close", () => done(() => browser("close")));
  });

// Returns one { out, night, seconds, zoom } per spec. `night` is the twin for GitHub's dark theme. `zoom` is the size of the app in the picture.
export function draw(files) {
  try {
    browser("open", "about:blank"); // so the first picture's time is not the browser's start
    return files.map((file) => {
      const start = performance.now();
      if (!/^[^.]+\.json$/.test(basename(file))) throw new Error(`${file} is not a <name>.json spec, or has another dot in its name`);
      for (const end of [".png", ".on-dark.png"]) rmSync(resolve(file).replace(/\.json$/, end), { force: true }); // a failed drawing leaves no old picture behind
      const { base, ...data } = load(file);
      const page = `${base}.page-${process.pid}.html`;
      writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>${fontsOf(data.look)}${css(data.look)}</style><body>${rough()}<script>${readInk};window.done=(${layout})(${JSON.stringify(data).replaceAll("<", "\\u003c")}).catch((e)=>({error:e.message}))</script>`);
      try {
        browser("open", pathToFileURL(page).href);
        browser("set", "viewport", "1600", "900", "2");
        const { h, zoom, dark, error } = browser("eval", "window.done").result;
        if (error) throw new Error(`${file}: ${error}`);
        if (h > data.look.width * data.look.tallest) throw new Error(`${file}: the picture would be ${Math.round(h)}px tall, over ${Math.round(data.look.width * data.look.tallest)}: crop the smallest element that holds the change, or narrow the viewport so the shots stand side by side`);
        browser("set", "viewport", `${data.look.width}`, `${Math.ceil(h)}`, "2");
        browser("eval", `document.documentElement.classList.toggle("dim", ${dark})`); // a dark app needs an edge on dark paper
        const shoot = (night, out) => {
          browser("eval", `document.documentElement.classList.toggle("night", ${night});new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))`); // or the change shows
          browser("screenshot", out);
          return out;
        };
        const out = shoot(false, `${base}.png`);
        const night = shoot(true, `${base}.on-dark.png`);
        return { out, night, seconds: (performance.now() - start) / 1000, zoom };
      } finally {
        rmSync(page, { force: true });
      }
    });
  } finally {
    browser("close");
  }
}

if (import.meta.main === undefined) throw new Error("needs Node 24.2 or newer");
if (import.meta.main) {
  try {
    if (process.argv.length < 3) throw new Error("usage: draw.mjs <spec.json>...");
    for (const { out, night, zoom } of draw(process.argv.slice(2))) console.log(`${[out, night].filter(Boolean).join("  ")}  app at ${Math.round(zoom * 100)}%. Next: step 5.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
