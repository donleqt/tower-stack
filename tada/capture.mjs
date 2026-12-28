// node capture.mjs <spec.json> <shot> <agent-browser session> [<shot> <session>]... [draw]
// Saves the open page and the box of every element the spec names, or fails. Never guesses.
import { spawn } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { openBrowser } from "./browser.mjs";
import { draw, warm } from "./draw.mjs";
import { looksSame } from "./same.mjs";

process.on("uncaughtException", (e) => fail(e.message));

const [file, ...rest] = process.argv.slice(2);
const drawn = rest.at(-1) === "draw";
const pairs = drawn ? rest.slice(0, -1) : rest;
const [name, session] = pairs;
const fail = (...lines) => {
  console.error(lines.join("\n"));
  process.exit(1);
};
if (!session || pairs.length % 2 || !/^[^.]+\.json$/.test(basename(file))) fail("usage: capture.mjs <spec.json> <shot> <session> [<shot> <session>]... [draw], no other dot in the name");
if (drawn || pairs.length > 2) {
  const sessions = pairs.filter((_, i) => i % 2);
  if (new Set(sessions).size < sessions.length) fail("two shots of one session need two captures, one after the other");
  const one = (i) =>
    new Promise((done) => {
      spawn(process.execPath, [import.meta.filename, file, pairs[2 * i], sessions[i]], { stdio: "inherit" }).on("close", done);
    });
  const [ready, ...codes] = await Promise.all([drawn && warm(), ...sessions.map((_, i) => one(i))]);
  if (codes.some(Boolean)) {
    ready?.();
    process.exit(1);
  }
  if (drawn) for (const { out, zoom } of draw([file])) console.log(`${out}  app at ${Math.round(zoom * 100)}%. Next: step 5.`);
  process.exit(0);
}
const shot = JSON.parse(readFileSync(file, "utf8")).shots[name];
if (!shot) fail(`no shot "${name}" in ${file}`);

const browser = openBrowser(session);
const inPage = (fn, arg) => browser(["eval", "--stdin"], `(${fn})(${JSON.stringify(arg)})`).result;

// Runs in the page. A locator is `css` or `css >> text`.
async function measure({ crop, targets, gaps, hover }) {
  const errors = [];
  // A closed list shows one option, not all of them.
  const says = (n) =>
    n.localName === "select" ? [...n.selectedOptions].map((o) => o.text).join(" ")
    : n.querySelector?.("select") ? [...n.childNodes].filter((c) => c.nodeType !== Node.COMMENT_NODE).map(says).join("")
    : n.textContent;
  const matches = (locator, faded = false) => {
    const [css, ...rest] = locator.split(" >> ");
    const plain = (words) => words.replace(/\s+/g, " "); // prices and times often hold a no-break space
    const text = plain(rest.join(" >> "));
    const hits = [...document.querySelectorAll(css)].filter(
      (e) => e.checkVisibility({ opacityProperty: !faded, visibilityProperty: true }) && (!text || plain(says(e)).includes(text)),
    );
    return text ? hits.filter((e) => !hits.some((o) => o !== e && e.contains(o))) : hits; // a list holds its item's text too
  };
  const find = (locator) => {
    const hits = matches(locator);
    if (hits.length === 1) return hits[0];
    errors.push(`${hits.length} matches for "${locator}", need 1`);
  };
  const clear = (color) => /^rgba.*, 0\)$|\/ 0\)$/.test(color);
  const filled = (s) => s.backgroundClip !== "text" && (!clear(s.backgroundColor) || s.backgroundImage !== "none" || s.backdropFilter !== "none");
  const borders = (s) => ["Top", "Right", "Bottom", "Left"].filter((side) => parseFloat(s[`border${side}Width`]) && !clear(s[`border${side}Color`]));
  const shadowed = (s) => [...s.boxShadow.matchAll(/([\w-]+\([^)]*\))([^,]*)/g)].some(([, color, sizes]) => !clear(color) && /[1-9]/.test(sizes));
  const outlined = (s) => s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 && !clear(s.outlineColor);
  const edged = (s) => borders(s).length > 0 || shadowed(s) || outlined(s);
  const words = (n) => {
    const range = document.createRange();
    range.selectNodeContents(n);
    return [...range.getClientRects()];
  };
  const texts = (parents) => parents.flatMap((p) => [...p.childNodes]).filter((n) => n.nodeType === Node.TEXT_NODE && n.data.trim()).flatMap(words);
  const content = (e) => [...e.childNodes].flatMap((n) => (n.nodeType === Node.ELEMENT_NODE && getComputedStyle(n).display === "contents" ? content(n) : [n]));
  const floats = (n) => n.nodeType === Node.ELEMENT_NODE && /absolute|fixed/.test(getComputedStyle(n).position); // a dot on a corner, a menu
  // An inline element is only as tall as its text, so its pictures and buttons count too.
  const inline = (e) =>
    content(e)
      .filter((c) => c.nodeType === Node.ELEMENT_NODE && c.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !floats(c))
      .flatMap((c) => (getComputedStyle(c).display === "inline" && !c.matches(media) ? inline(c) : [c.getBoundingClientRect()]));
  // Plain text fills its line, so take the words instead of the empty space after them.
  const lines = (e) => {
    const s = getComputedStyle(e);
    if (e.childElementCount || e.matches("button, a, [role]") || !e.textContent.trim() || filled(s) || edged(s) || decorated(e))
      return [...(s.display === "inline" && !e.matches(media) ? inline(e) : []), ...e.getClientRects()];
    const rects = words(e);
    return rects.length ? rects : [...e.getClientRects()]; // a text field keeps its words to itself
  };
  const parents = (e) => {
    const { position } = getComputedStyle(e);
    const parent = position === "fixed" ? null : position === "absolute" ? e.offsetParent : e.parentElement;
    return parent && parent !== document.body ? [parent, ...parents(parent)] : [];
  };
  const overlap = (a, b) => {
    const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
    return new DOMRect(x, y, Math.max(0, Math.min(a.right, b.right) - x), Math.max(0, Math.min(a.bottom, b.bottom) - y));
  };
  const holds = (a, b) => b.x >= a.x - 1 && b.y >= a.y - 1 && b.right <= a.right + 1 && b.bottom <= a.bottom + 1;
  const meet = (a, b) => [overlap(a, b)].some((r) => r.width > 0.5 && r.height > 0.5);
  const around = (rects) => {
    const [x, y] = [Math.min(...rects.map((r) => r.x)), Math.min(...rects.map((r) => r.y))];
    return new DOMRect(x, y, Math.max(...rects.map((r) => r.right)) - x, Math.max(...rects.map((r) => r.bottom)) - y);
  };
  // The part of a box that `p` lets through.
  const clip = (r, p) => {
    const [s, b] = [getComputedStyle(p), p.getBoundingClientRect()];
    const [x, y] = [s.overflowX !== "visible", s.overflowY !== "visible"];
    return overlap(r, new DOMRect(x ? b.x : -1e6, y ? b.y : -1e6, x ? b.width : 2e6, y ? b.height : 2e6));
  };
  // The part of `e` that shows. Text shortened with "…" is fine, a target half scrolled away is not.
  const look = (e) => {
    const clips = [e, ...parents(e)].filter((p) => p !== document.documentElement && getComputedStyle(p).overflow !== "visible");
    const drawn = lines(e).filter((r) => r.width && r.height);
    const all = drawn.length ? drawn : [e.getBoundingClientRect()];
    // From the inside out: what a scroll box hides can be scrolled into view, the rest is how it looks.
    const { box, cut } = clips.reduce(
      ({ box, cut }, p) => {
        const left = clip(box, p);
        const hides = (side, overflow) => p !== e && /auto|scroll/.test(overflow) && box[side] - left[side] > 1;
        const s = getComputedStyle(p);
        return { box: left, cut: cut || hides("width", s.overflowX) || hides("height", s.overflowY) };
      },
      { box: around(all), cut: false },
    );
    return { box, first: clips.reduce(clip, all[0]), cut: cut || box.width < 1 || box.height < 1 };
  };
  const inside = (r, x, y) => x >= r.x && x <= r.right && y >= r.y && y <= r.bottom;
  const media = "img, svg, svg *, canvas, video, iframe";
  const flat = (transform) => [new DOMMatrix(transform)].some((m) => m.a * m.d === m.b * m.c); // scaled to nothing
  const extras = (e, ends = ["::before", "::after"]) =>
    ends
      .map((p) => getComputedStyle(e, p))
      .filter((s) => !/^(none|normal)$/.test(s.content) && s.display !== "none" && s.visibility === "visible" && s.opacity !== "0" && !flat(s.transform) && (filled(s) || edged(s) || s.content !== '""'));
  const decorated = (e) => extras(e).length > 0;
  const faint = (e) => getComputedStyle(e).mixBlendMode !== "normal" || [e, ...parents(e)].reduce((o, p) => o * getComputedStyle(p).opacity, 1) < 0.1; // grain over the page
  const paints = (e, x, y) =>
    e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    (filled(getComputedStyle(e)) ||
      e.matches(media) ||
      [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim() && words(n).some((r) => inside(r, x, y))) ||
      decorated(e) ||
      // The page's hit test stops at a web component, so look inside it.
      (e.shadowRoot?.elementsFromPoint(x, y) ?? []).some((o) => o.getRootNode() === e.shadowRoot && paints(o, x, y)));
  // What is drawn over `e` at a point, unless it belongs to one of `wanted`.
  const cover = (e, x, y, wanted) => {
    const stack = document.elementsFromPoint(x, y);
    const own = stack.findIndex((o) => (e.ownerSVGElement ?? e).contains(o)); // a drawn line rarely runs through its middle
    if (own < 0 && wanted === undefined && !e.closest("[inert]")) return stack[0]; // a target must be there
    const dialog = own < 0 && stack[0]?.closest("dialog:modal"); // nothing behind it can be hit
    if (dialog && !dialog.contains(e) && !e.contains(dialog)) return dialog;
    // A page behind an overlay is often inert: then it is never hit, and all that is left lies over or behind it.
    return stack.slice(0, own < 0 && e.closest("[inert]") ? undefined : Math.max(own, 0)).find((o) => paints(o, x, y) && !faint(o) && !o.contains(e) && !wanted?.some((t) => t.contains(o) || o.contains(t)));
  };
  // The first thing drawn over any part of a box.
  const every = (from, length) => (length < 4 ? [from + length / 2] : [...Array.from({ length: Math.ceil((length - 4) / 12) }, (_, i) => from + 2 + i * 12), from + length - 2]);
  const covering = (e, r, wanted) => every(r.x, r.width).flatMap((x) => every(r.y, r.height).map((y) => cover(e, x, y, wanted))).find(Boolean);
  // A label on a bar or a picture is part of what it sits on, a layer that hides it or its words is not.
  const sitsOn = (o, e) => {
    const top = [...e.parentElement.children].find((c) => c.contains(o));
    const [a, b, c] = [top, e, o].map((x) => x?.getBoundingClientRect());
    if ((filled(getComputedStyle(o)) || o.matches(media)) && (c.width * c.height > 0.9 * b.width * b.height || texts([e, ...e.querySelectorAll("*")]).some((w) => meet(w, c)))) return false;
    return a && e.parentElement !== document.body && getComputedStyle(top).position !== "fixed" && holds(b, a);
  };
  // A bar over part of a row hides it, a badge on its corner does not.
  const hiding = (e, r, middle) => {
    const at = (part) => [0.02, 0.15, 0.3, 0.5, 0.7, 0.85, 0.98].map((f) => part(f));
    const found = at((x) => at((y) => cover(e, r.x + x * r.width, r.y + y * r.height, []))).flat(2).filter((o) => o && !sitsOn(o, e));
    const over = cover(e, ...middle);
    return over && !sitsOn(over, e) ? over : found.length > 12 && found[0];
  };
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  // The padding of an element, or the empty space between two, as the page really has it.
  const inset = (r, s, kind, zoom = 1) => {
    const [t, right, b, l] = ["Top", "Right", "Bottom", "Left"].map((side) => zoom * parseFloat(s[kind === "border" ? `border${side}Width` : `padding${side}`]));
    return new DOMRect(r.x + l, r.y + t, r.width - l - right, r.height - t - b);
  };
  const round = (px) => Math.round(px * 10) / 10;
  const paddingBoxes = (locator) => {
    const e = find(locator);
    if (!e) return [];
    const s = getComputedStyle(e);
    const zoom = [e, ...parents(e)].map((p) => getComputedStyle(p)).reduce((z, p) => z * (Math.abs(new DOMMatrix(p.transform).a) || 1) * (parseFloat(p.scale) || 1), 1);
    const outer = inset(e.getBoundingClientRect(), s, "border", zoom);
    const inner = inset(outer, s, "padding", zoom);
    const sides = [
      { x: outer.x, y: outer.y, w: outer.width, h: inner.y - outer.y, px: round(inner.y - outer.y), side: "top" },
      { x: outer.x, y: inner.bottom, w: outer.width, h: outer.bottom - inner.bottom, px: round(outer.bottom - inner.bottom), side: "bottom" },
      { x: outer.x, y: inner.y, w: inner.x - outer.x, h: inner.height, px: round(inner.x - outer.x), side: "left" },
      { x: inner.right, y: inner.y, w: outer.right - inner.right, h: inner.height, px: round(outer.right - inner.right), side: "right" },
    ];
    return sides.some((b) => b.px) ? sides.filter((b) => b.px) : sides.slice(0, 1); // none at all is a finding too: 0px
  };
  // The line that holds the words is taller than its letters. The browser rounds, so at an edge of the box take the edge.
  const line = (w, box, s) => {
    const room = (parseFloat(s.lineHeight) - w.height) / 2 || 0;
    const near = (edge, y) => (Math.abs(edge - y) < 1 ? edge : y);
    const top = near(box.y, w.y - room);
    return new DOMRect(w.x, top, w.width, near(box.bottom, w.bottom + room) - top);
  };
  // White on white: in the middle and at each side, painting it changes nothing.
  const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const paint = (color) => {
    pen.fillStyle = color;
    pen.fillRect(0, 0, 1, 1);
    return pen.getImageData(0, 0, 1, 1).data.join();
  };
  const blends = (e, r, s) =>
    s.backgroundImage === "none" &&
    s.backdropFilter === "none" &&
    [[0.5, 0.5], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]].every(([x, y]) => {
      const stack = document.elementsFromPoint(r.x + 1 + x * (r.width - 2), r.y + 1 + y * (r.height - 2));
      const under = new Set([document.documentElement, document.body, ...stack.slice(stack.indexOf(e) + 1).reverse().filter((o) => o.checkVisibility({ opacityProperty: true, visibilityProperty: true }))]);
      if ([...under].some((o) => o.matches(media) || [getComputedStyle(o), ...extras(o).filter(filled)].some((u) => u.backgroundImage !== "none" && u.backgroundClip !== "text"))) return false;
      paint("#fff");
      return [...under].map((o) => paint(getComputedStyle(o).backgroundColor)).at(-1) === paint(s.backgroundColor);
    });
  // Text or a dot from the stylesheet, beside the words it belongs to.
  const beside = (x, first, s, flow, box) => {
    const [sized, gap] = [parseFloat(x.width), parseFloat(s.columnGap) || 0];
    const row = /flex/.test(s.display) && s.flexDirection === "row" && /normal|start/.test(s.justifyContent);
    if (!flow.length || !(row || /^inline/.test(x.display)) || (Number.isNaN(sized) && !/^"[^"]*"$/.test(x.content))) return box;
    pen.font = x.font;
    const sides = Number.isNaN(sized) || x.boxSizing === "content-box" ? ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((sum, side) => sum + parseFloat(x[side]), 0) : 0;
    const [width, next] = [(Number.isNaN(sized) ? pen.measureText(x.content.slice(1, -1)).width : sized) + sides, first ? flow[0] : flow.at(-1)];
    return new DOMRect(first ? next.x - (row ? gap : 0) - parseFloat(x.marginRight) - width : next.right + (row ? gap : 0) + parseFloat(x.marginLeft), next.y, width, next.height);
  };
  const block = (e) => (getComputedStyle(e).display === "inline" ? block(e.parentElement) : e);
  const inner = (e) => [getComputedStyle(e)].map((s) => inset(inset(e.getBoundingClientRect(), s, "border"), s, "padding"))[0];
  const strips = (e) => {
    const [r, s] = [e.getBoundingClientRect(), getComputedStyle(e)];
    const [top, right, bottom, left] = ["Top", "Right", "Bottom", "Left"].map((side) => parseFloat(s[`border${side}Width`]));
    return {
      Top: new DOMRect(r.x, r.y, r.width, top),
      Bottom: new DOMRect(r.x, r.bottom - bottom, r.width, bottom),
      Left: new DOMRect(r.x, r.y, left, r.height),
      Right: new DOMRect(r.right - right, r.y, right, r.height),
    };
  };
  // The box a person sees: padding and the empty rest of a line do not count, unless a colour or border shows them.
  const visible = (e) => {
    const [r, s] = [e.getBoundingClientRect(), getComputedStyle(e)];
    const out = (x) => /absolute|fixed/.test(x.position);
    const behindIt = extras(e).filter(out);
    if ((filled(s) && !blends(e, r, s)) || shadowed(s) || outlined(s) || e.shadowRoot || e.matches(`${media}, input, textarea, select`)) return r;
    if (behindIt.some((x) => parseFloat(x.width) > r.width - 4 && parseFloat(x.height) > r.height - 4)) return r; // a background, not a dot or underline
    const box = inner(e);
    const partsOf = (nodes) =>
      nodes
        .flatMap((n) =>
          n.nodeType === Node.TEXT_NODE
            ? n.data.trim() ? words(n).map((w) => line(w, inner(block(e)), s)) : []
            : n.nodeType === Node.ELEMENT_NODE && n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [visible(n)] : [],
        )
        .filter(Boolean)
        .map((p) => clip(p, e))
        .filter((p) => p.width && p.height && Math.max(p.width, p.height) > 1); // 1x1 is text for screen readers
    const flow = partsOf(content(e).filter((n) => !floats(n)));
    // A photo or pill that fills the card is its edge, a dot or menu that hangs out of it is not.
    const layers = partsOf(content(e).filter((n) => floats(n) && (!flow.length || holds(r, n.getBoundingClientRect()))));
    const parts = [...flow, ...layers, ...borders(s).map((side) => strips(e)[side]), ...["::before", "::after"].flatMap((end) => extras(e, [end]).filter((x) => !out(x)).map((x) => beside(x, end === "::before", s, flow, box)))];
    return parts.length ? around(parts) : behindIt.length ? r : undefined;
  };
  const gapBoxes = ({ from, to }) => {
    const ends = [from, to].map((l) => find(l)).filter(Boolean);
    if (ends.length < 2) return [];
    const full = ends.map((e) => e.getBoundingClientRect());
    const seen = ends.map((e, i) => parents(e).filter((p) => p !== document.documentElement).reduce(clip, visible(e) ?? full[i])); // the rest of a "read more" does not show
    const both = ([a, b], start, end) => [Math.max(a[start], b[start]), Math.min(a[end], b[end])];
    // A title at the left over a button at the right: only their rows share a column.
    const [y, x] = [both(seen, "top", "bottom"), both(seen, "left", "right")];
    const diagonal = y[0] >= y[1] && x[0] >= x[1];
    const [near, far] = diagonal ? both(full, "left", "right") : x;
    const [low, high] = diagonal && near >= far ? both(full, "top", "bottom") : y;
    if (low >= high === near >= far) {
      errors.push(`no straight gap between "${from}" and "${to}"`);
      return [];
    }
    const strip = low >= high ? new DOMRect(near, high, far - near, low - high) : new DOMRect(far, low, near - far, high - low);
    const outside = [...document.querySelectorAll("*")].filter((p) => !ends.includes(p) && ends.some((e) => p.contains(e)));
    if (texts(outside).some((r) => meet(r, strip))) errors.push(`text is between "${from}" and "${to}": measure up to it`);
    const between = [...document.body.querySelectorAll("*")].find((o) => {
      if (ends.some((e) => e.contains(o) || o.contains(e)) || faint(o)) return false;
      const part = lines(o).map((r) => overlap(r, strip)).find((r) => r.width > 0.5 && r.height > 0.5);
      if (!part) return false;
      const at = [part.x + part.width / 2, part.y + part.height / 2];
      const stack = document.elementsFromPoint(...at);
      return stack.includes(o) && (paints(o, ...at) || edged(getComputedStyle(o))) && stack.indexOf(o) < stack.findIndex((p) => ends.every((e) => p.contains(e))); // what lies behind both is background
    });
    const edge = outside.find((p) => !ends.every((e) => p.contains(e)) && borders(getComputedStyle(p)).some((side) => meet(strips(p)[side], strip)));
    if (edge) errors.push(`the border of <${edge.localName}> is between "${from}" and "${to}": measure up to it`);
    if (between) errors.push(`<${between.localName}> is between "${from}" and "${to}": measure up to it`);
    return [{ x: strip.x, y: strip.y, w: strip.width, h: strip.height, px: round(low >= high ? strip.height : strip.width) }];
  };

  await document.fonts.ready;
  const still = new CSSStyleSheet(); // a blinking text cursor makes every other picture differ
  still.replaceSync("*{caret-animation:manual!important}");
  document.adoptedStyleSheets.push(still);
  const target = matches(crop)[0] ?? matches(crop, true)[0]; // it may fade in once it is on screen
  const whole = target?.matches("html, body"); // the window as it stands
  const backgrounds = target ? [target, ...target.querySelectorAll("*")].flatMap((e) => [...getComputedStyle(e).backgroundImage.matchAll(/url\("(.+?)"\)/g)].map(([, src]) => ({ e, image: Object.assign(new Image(), { src }) }))) : [];
  const pictures = [...(target ? [target, ...target.querySelectorAll("img")].filter((e) => e.matches("img") && e.checkVisibility()).map((e) => ({ e, image: e })) : []), ...backgrounds];
  const center = () => {
    if (hover || !target || whole) return;
    const { top, bottom } = target.getBoundingClientRect();
    if (top >= 0 && bottom <= innerHeight && [target, ...parents(target)].some((p) => getComputedStyle(p).position === "sticky")) return; // scrolling would unstick it
    // Centering also scrolls boxes a user cannot scroll, so put those back.
    const held = parents(target).map((p) => [p, p.scrollLeft, p.scrollTop, getComputedStyle(p)]);
    // The middle, unless a bar that stays at the top or bottom would cover it there.
    ["center", "end", "start"].find((block) => {
      target.scrollIntoView({ block, inline: "nearest", behavior: "instant" });
      return !covering(target, overlap(target.getBoundingClientRect(), new DOMRect(0, 0, innerWidth, innerHeight)), []);
    }) ?? target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    for (const [p, left, top, s] of held) p.scrollTo({ left: s.overflowX === "hidden" ? left : p.scrollLeft, top: s.overflowY === "hidden" ? top : p.scrollTop, behavior: "instant" });
  };
  center();
  await frame();
  await Promise.race([
    Promise.all(pictures.map(({ image }) => image.decode().catch(() => {}))),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
  // How much of an animated element is on screen.
  const showing = ({ effect: { target, pseudoElement } }) => {
    const r = parents(target).filter((p) => p !== document.documentElement).reduce(clip, overlap(target.getBoundingClientRect(), new DOMRect(0, 0, innerWidth, innerHeight)));
    return Number(getComputedStyle(target, pseudoElement).opacity) * r.width * r.height;
  };
  const stop = (a, time) => {
    a.pause();
    a.currentTime = time;
    return showing(a);
  };
  const running = document.getAnimations().filter((a) => a.timeline === document.timeline && a.playbackRate).map((a) => ({ a, time: a.currentTime, now: showing(a), ...a.effect.getComputedTiming() }));
  const endless = running.filter((r) => r.endTime === Infinity);
  for (const r of endless) {
    const { a, time, now, delay, duration } = r;
    a.cancel();
    if (now < 1 && endless.some((o) => o !== r && o.now >= 1 && o.a.effect.target.parentElement === a.effect.target.parentElement)) stop(a, time); // words that take turns
    else if (showing(a) >= 1) continue;
    else if (now >= 1) stop(a, time);
    // A loading bar can be off its track, so stop it where most of it shows.
    else r.now = stop(a, [0.5, 0.25, 0.75, 0].map((part) => delay + duration * part).reduce((best, t) => (stop(a, t) > stop(a, best) ? t : best)));
  }
  for (const { a, time, now, endTime } of running.filter((r) => r.endTime !== Infinity)) {
    // To its last moment, not past it: that would close a toast. One that leaves in the end stays as it is.
    if (endTime <= 1000) a.finish();
    else if (stop(a, endTime - 0.01) < now / 100) stop(a, time);
  }
  await frame();
  center(); // again, now that nothing grows any more
  await frame();

  errors.length = 0;
  const touchable = new CSSStyleSheet(); // or the checks miss what ignores the mouse
  touchable.replaceSync("*{pointer-events:auto!important}");
  const touch = (on) => (document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter((s) => s !== touchable), ...(on ? [touchable] : [])]);
  const boxes = {};
  const marked = targets.map((t) => find(t)).filter(Boolean);
  errors.length = 0; // the loop below reports them once
  for (const locator of new Set([crop, ...targets])) {
    const e = find(locator);
    if (!e) continue;
    if (whole && locator === crop) {
      boxes[locator] = { x: 0, y: 0, w: innerWidth, h: innerHeight };
      continue;
    }
    const { box, first, cut } = look(e);
    const r = overlap(box, new DOMRect(0, 0, innerWidth, innerHeight));
    if (box.width - r.width > 1 || box.height - r.height > 1) {
      errors.push(`"${locator}" is ${Math.ceil(box.width)}x${Math.ceil(box.height)} and does not fit the ${innerWidth}x${innerHeight} viewport`);
      continue;
    }
    if (cut) errors.push(`"${locator}" is cut off by its scroll box: scroll it into view, or name a part of it that fits`);
    // The crop may not be covered anywhere: a dialog or toast may hide any part.
    touch(true);
    const over =
      (targets.includes(locator) && hiding(e, r, [first.x + first.width / 2, first.y + first.height / 2])) ||
      (locator === crop && covering(e, r, marked.filter((t) => t !== e)));
    touch(false); // at once, so a hover stays as it was
    if (over) errors.push(`"${locator}" is covered by <${over.localName}>: close it, or crop an element that holds both`);
    boxes[locator] = { x: r.x, y: r.y, w: r.width, h: r.height };
  }
  if (devicePixelRatio < 2) errors.push("picture would be blurry: set viewport <w> <h> 2");
  touch(true);
  const measured = gaps.map((g) => (g.padding ? paddingBoxes(g.padding) : gapBoxes(g)));
  touch(false);
  const c = boxes[crop];
  if (c && pictures.some(({ e, image }) => !image.complete && meet(e.getBoundingClientRect(), new DOMRect(c.x, c.y, c.w, c.h)))) errors.push("a picture in the crop is still loading, try again");
  if (c && measured.flat().some((m) => Math.max(c.x - m.x, c.y - m.y, m.x + m.w - c.x - c.w, m.y + m.h - c.y - c.h) > 0.5)) errors.push(`a gap is outside "${crop}": crop an element that holds it`);
  return { errors, boxes, gaps: measured, viewport: { w: innerWidth, h: innerHeight } };
}

const want = { crop: shot.crop, hover: shot.hover, gaps: shot.gaps ?? [], targets: [...(shot.notes ?? []).map((n) => n.at), ...(shot.gaps ?? []).flatMap(Object.values)] };
const base = resolve(file).replace(/\.json$/, `.${name}`);
for (const end of ["png", "boxes.json"]) rmSync(`${base}.${end}`, { force: true }); // a failed capture leaves nothing old behind
if (!shot.hover) browser(["mouse", "move", "9999", "9999"]); // far outside, so nothing is hovered
const before = inPage(measure, want);
if (before.errors.length) fail(...before.errors);
const shoot = () => {
  browser(["screenshot", `${base}.png`]);
  return readFileSync(`${base}.png`, "base64");
};
// Chrome can leave text soft after a movement, until something makes it paint the page again.
async function repaint() {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  document.documentElement.style.setProperty("filter", "opacity(0.999)");
  await frame();
  document.documentElement.style.removeProperty("filter");
  await new Promise((r) => setTimeout(r, 300));
}
// Some fades run in script, so shoot until two pictures in a row are the same.
const settle = (last, tries) => {
  inPage(repaint);
  const next = shoot();
  return looksSame(last, next, { ...before.boxes[shot.crop], of: before.viewport.w }) || (tries > 0 && settle(next, tries - 1));
};
if (!settle(shoot(), 8)) {
  rmSync(`${base}.png`);
  fail("something in the crop keeps changing: stop it in the page, or crop without it");
}
if (JSON.stringify(inPage(measure, want)) !== JSON.stringify(before)) {
  rmSync(`${base}.png`);
  fail("the page moved during the capture, try again");
}
writeFileSync(`${base}.boxes.json`, JSON.stringify({ boxes: before.boxes, gaps: before.gaps.map((marks, i) => ({ of: shot.gaps[i], marks })), viewport: before.viewport }));
console.log(`${base}.png`);
for (const [i, marks] of before.gaps.entries()) console.log(`  ${Object.values(shot.gaps[i]).join(" to ")}: ${marks.map((m) => `${m.side ? `${m.side} ` : ""}${m.px}px`).join(", ")}`);
