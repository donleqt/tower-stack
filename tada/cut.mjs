// node cut.mjs <spec.json>   Cuts <spec>.mp4 from the takes of record.mjs. Needs no running app.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ffmpeg, openBrowser } from "./browser.mjs";
import { readInk } from "./ink.mjs";
import lookOf, { fontsOf, rough, wave } from "./look.mjs";

const fps = 60;
const scale = 2;
const press = 0.4; // how long the tap mark shows
const fade = 0.1; // a bubble comes and goes
const move = 0.6; // the next shot slides over the last one, and at the end they move side by side
const longest = 15; // without the moves
const patience = 2.5; // a step longer than this, such as a slow save, plays faster
const whole = (s) => Math.round(s * fps) / fps;
// A film has no colour label; ffmpeg would guess from its size.
const colours = "flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt601,format=gbrp";
const span = ({ from = 0.3, to = from }) => [from, Math.max(to, from + 1 / fps)];
const reading = (text) => whole(0.6 + 0.2 * text.split(/\s+/).length);

// One frame of a film. Its colours differ a little from the screenshot's, which shows where they meet.
function frameAt(movie, seconds, out) {
  const { status, stderr } = ffmpeg(["-v", "error", "-y", "-i", movie, "-vf", `fps=${fps},trim=start=${seconds},scale=${colours}`, "-frames:v", "1", "-update", "1", out], 60000);
  try {
    if (status !== 0) throw new Error(`ffmpeg could not read ${movie}: ${stderr.trim()}`);
    return `data:image/png;base64,${readFileSync(out, "base64")}`;
  } finally {
    rmSync(out, { force: true });
  }
}

function load(file) {
  const base = resolve(file).replace(/\.json$/, "");
  const { claim, shots, ...spec } = JSON.parse(readFileSync(file, "utf8"));
  if (!claim) throw new Error(`${file} has no claim`);
  const loaded = Object.entries(shots).map(([name, { steps, slow = 1, label }]) => {
    const take = JSON.parse(readFileSync(`${base}.${name}.film.json`, "utf8"));
    const acts = (list) => JSON.stringify(list.map(({ press, do: command, say, then }) => [press, command, say?.at, then?.at]));
    if (acts(take.steps) !== acts(steps) || take.slow !== slow) throw new Error(`the steps of "${name}" changed since they were filmed, film them again`);
    const image = ({ picture, boxes, viewport }) => ({ src: `data:image/png;base64,${readFileSync(picture, "base64")}`, boxes, viewport });
    const [first, end] = [take.films[0], take.films.at(-1)];
    const out = `${base}.frame-${process.pid}.png`;
    return {
      name,
      filmed: { start: frameAt(first.movie, span(first)[0], out), end: frameAt(end.movie, span(end)[1] - 1 / fps, out) },
      label: label ?? (Object.keys(shots).length > 1 ? name[0].toUpperCase() + name.slice(1) : ""),
      slow,
      steps: take.films.map((f, i) => ({ ...steps[i], ...f, fast: slow === 1 && f.to - f.from > patience ? Math.ceil((f.to - f.from) / 2) : 1, start: image(f.start), end: image(f.end) })),
    };
  });
  const sizes = loaded.flatMap((s) => s.steps.flatMap((f) => [f.start, f.end])).map(({ viewport: v }) => `${v.w}x${v.h}`);
  if (new Set(sizes).size > 1) throw new Error("the takes have different viewports, so the scales would differ");
  return { base, claim, shots: loaded, look: lookOf(spec, file) };
}

// Runs in the page. Draws everything but the film, each as a see-through picture of the whole stage.
async function paint({ claim, shots, look, wave, scale, frames }) {
  await Promise.all([...document.fonts].map((f) => f.load()));
  const { viewport } = shots[0].steps[0].start;
  const side = (look.width - 2 * look.edge) / viewport.w;
  const margin = 16;
  const tall = (look.clipHeight - 2 * margin) / viewport.h;
  // The tag stands beside a phone and above a wide window.
  const beside = look.width - viewport.w * Math.min(look.clipZoom, tall) >= 2 * 150;
  const top = beside || !shots.some((s) => s.label || s.slow > 1 || s.steps.some((f) => f.fast > 1)) ? margin : 54;
  const zoom = beside ? Math.min(look.clipZoom, tall) : Math.min(1, side, (look.clipHeight - top - margin) / viewport.h);
  const even = (v) => 2 * Math.round(v / 2);
  const app = { w: even(viewport.w * zoom), h: even(viewport.h * zoom), y: top };
  app.x = even((look.width - app.w) / 2);
  const stage = { w: look.width, h: even(top + app.h + margin) };
  const styleOf = (shot) => (shot.name === "before" ? look.before : look.after);
  const picture = async (src) => {
    const image = Object.assign(new Image(), { src });
    await image.decode();
    return image;
  };
  const paper = (c) => {
    c.fillStyle = look.paper;
    c.fillRect(0, 0, stage.w, stage.h);
  };
  const drawn = (draw) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: stage.w * scale, height: stage.h * scale });
    const c = canvas.getContext("2d");
    c.scale(scale, scale);
    c.textBaseline = "middle";
    draw(c);
    return canvas;
  };
  const sheet = (draw) => drawn(draw).toDataURL("image/png").split(",")[1];
  const font = (c, size, weight = look.plain ? 500 : 600) => Object.assign(c, { font: `${weight} ${size}px "${look.noteFamily}", ${look.family}, system-ui`, letterSpacing: look.plain ? "-0.02em" : "0px" });
  const titled = (c) => (look.plain ? Object.assign(c, { font: `600 ${look.title}px ${look.family}, system-ui`, letterSpacing: "-0.035em" }) : font(c, look.title, 700));
  const name = (c, shot, x, y) => {
    if (!shot.label) return;
    const { back, text, tilt, dot } = styleOf(shot);
    if (look.plain) {
      c.fillStyle = dot;
      c.beginPath();
      c.arc(x + 5, y + 15, 5, 0, 7);
      c.fill();
      font(c, 16).fillStyle = look.ink;
      c.fillText(shot.label, x + 19, y + 16);
      return;
    }
    const w = font(c, 16, 700).measureText(shot.label).width + 20;
    c.save();
    c.translate(x + w / 2, y + 15);
    c.rotate((tilt * Math.PI) / 180);
    c.fillStyle = back;
    c.beginPath();
    c.roundRect(-w / 2, -14, w, 28, 2);
    c.fill();
    c.fillStyle = text;
    c.fillText(shot.label, 10 - w / 2, 1);
    c.restore();
  };
  // Beside the shot's name, or below it when the tag stands beside a phone.
  const speed = (c, shot, text) => {
    const after = shot.label ? font(c, 16, 700).measureText(shot.label).width + 34 : 0;
    font(c, 15).fillStyle = look.speed;
    c.fillText(text, look.edge + (beside ? 0 : after), beside ? app.y + 62 : 27.5);
  };
  const outline = (c, r) => {
    c.beginPath();
    c.roundRect(r.x, r.y, r.w, r.h, 14);
  };
  // The page's blur is in its own pixels, a canvas counts its own.
  const shade = (c, [down, blur, colour]) => Object.assign(c, { shadowColor: colour, shadowBlur: blur * scale, shadowOffsetY: down * scale });
  const lifted = (c, r) => {
    outline(c, r);
    c.save();
    c.fillStyle = "#fff"; // the film covers it
    for (const shadow of look.shadow) {
      shade(c, shadow);
      c.fill();
    }
    c.restore();
  };
  const placed = (box, r, z) => ({ x: r.x + box.x * z, y: r.y + box.y * z, w: box.w * z, h: box.h * z });

  // A bubble beside its target that covers no text or icon, its tip on the target's edge.
  const tag = beside ? { x: look.edge, y: app.y, w: 150, h: 76 } : { x: look.edge, y: 0, w: 320, h: 46 };
  const bubble = async (shot, { src, boxes }, { at, text }, size, r = app, z = zoom, room = { x: 0, y: 0, ...stage }) => {
    const ink = readInk(await picture(src), { crop: { x: 0, y: 0, ...viewport }, viewport });
    const covers = (b, mx, my) => ink.text({ x: (b.x - r.x) / z, y: (b.y - r.y) / z, w: b.w / z, h: b.h / z }, mx, my) > 0;
    const pen = font(document.createElement("canvas").getContext("2d"), size);
    const [w, h] = [pen.measureText(text).width + size * 1.2, size * 1.66];
    const target = placed(boxes[at], r, z);
    const near = (v, low, high) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, v)));
    let best;
    for (let y = room.y + 4; y <= room.y + room.h - h - 4; y += 2) {
      for (let x = room.x + 4; x <= room.x + room.w - w - 4; x += 2) {
        const [dx, dy] = [Math.max(target.x - x - w, x - target.x - target.w), Math.max(target.y - y - h, y - target.y - target.h)];
        const flat = dx >= dy; // beside the target, not above or below it
        const gap = Math.max(dx, dy);
        if (gap < 18 || gap > 90 || Math.min(dx, dy) > -8) continue;
        const [cx, cy] = [x + w / 2, y + h / 2];
        const tip = flat
          ? { x: cx > target.x ? target.x + target.w + 5 : target.x - 5, y: near(cy, target.y + 4, target.y + target.h - 4) }
          : { x: near(cx, target.x + 10, target.x + target.w - 10), y: cy > target.y ? target.y + target.h + 5 : target.y - 5 };
        const root = flat ? { x: cx > target.x ? x : x + w, y: near(tip.y, y + 17, y + h - 17) } : { x: near(tip.x, x + 18, x + w - 18), y: cy > target.y ? y : y + h };
        const cost = gap + (flat ? (cx > target.x ? 0 : 6) + Math.abs(cy - tip.y) : 12 + Math.abs(cx - tip.x) / 4);
        if (cost >= best?.cost || (r === app && x < tag.x + tag.w && x + w > tag.x && y < tag.y + tag.h && y + h > tag.y) || covers({ x, y, w, h }, 4, 2)) continue;
        const tail = { x: Math.min(tip.x, root.x), y: Math.min(tip.y, root.y), w: Math.abs(tip.x - root.x), h: Math.abs(tip.y - root.y) };
        if (covers(tail, 2, 2)) continue;
        best = { x, y, tip, root, flat, cost };
      }
    }
    if (!best) throw new Error(`no blank room for "${text}" beside "${at}" in "${shot.name}": shorten it, point at a smaller target, or use a larger viewport`);
    const { x, y, tip, root, flat } = best;
    const { back, text: words, line, lineWidth, shadow } = styleOf(shot);
    const shapes = [new Path2D(), new Path2D()];
    shapes[0].roundRect(x, y, w, h, look.plain ? 8 : 9);
    if (look.plain) shapes.push(new Path2D());
    shapes[2]?.arc(tip.x, tip.y, 4.5, 0, 7);
    if (look.plain) for (const half of [-1, 1]) shapes[1].lineTo(tip.x + (flat ? 0 : half), tip.y + (flat ? half : 0));
    else shapes[1].moveTo(tip.x, tip.y);
    const inward = flat ? Math.sign(x + w / 2 - tip.x) * 4 : Math.sign(y + h / 2 - tip.y) * 4;
    for (const half of look.plain ? [1, -1] : [-7.5, 7.5]) shapes[1].lineTo(root.x + (flat ? inward : half), root.y + (flat ? half : inward));
    shapes[1].closePath();
    const plain = drawn((c) => {
      Object.assign(c, { strokeStyle: line, fillStyle: back, lineWidth, lineJoin: "round" });
      for (const s of shapes) c.stroke(s);
      for (const s of shapes) c.fill(s);
    });
    const sketched = look.plain ? plain : drawn((c) => {
      c.filter = "url(#rough)";
      c.drawImage(plain, 0, 0, stage.w, stage.h);
    });
    const whole = drawn((c) => {
      c.save();
      shade(c, shadow);
      c.drawImage(sketched, 0, 0, stage.w, stage.h);
      c.restore();
      font(c, size).fillStyle = words;
      c.fillText(text, x + size * 0.6, y + h / 2 + 0.5);
    });
    return (c) => c.drawImage(whole, 0, 0, stage.w, stage.h);
  };

  // What moves between shots, over the bare paper: 0 is where the last shot stopped, 1 where the next one starts.
  const ease = (t) => t * t * (3 - 2 * t);
  const faded = (c, alpha, draw) => {
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, alpha));
    draw();
    c.restore();
  };
  const card = (c, images, r, { tall = app.h, off = 0, lift = 0, line = 1 }) => {
    if (lift) {
      c.save();
      Object.assign(c, { shadowColor: `rgb(0 0 0/${0.35 * lift})`, shadowBlur: 30 * scale });
      outline(c, r);
      c.fill();
      c.restore();
    }
    faded(c, line, () => lifted(c, r));
    c.save();
    outline(c, r);
    c.clip();
    c.imageSmoothingQuality = "high";
    for (const [image, alpha] of images) faded(c, alpha, () => c.drawImage(image, r.x, r.y - off, r.w, tall));
    c.restore();
  };
  const nameTop = beside ? app.y + 8 : 12;
  const pace = (c, shot) => shot.slow > 1 && speed(c, shot, `Slowed down ${shot.slow}×`);
  const heading = (c, shot) => {
    name(c, shot, look.edge, nameTop);
    pace(c, shot);
  };
  const film = (draw) => Array.from({ length: frames }, (_, i) => sheet((c) => draw(c, i / frames)));

  const painted = [];
  let bubbleNow;
  for (const shot of shots) {
    const frame = sheet((c) => {
      paper(c);
      heading(c, shot);
      lifted(c, app);
      outline(c, app);
      c.globalCompositeOperation = "destination-out";
      c.fill();
    });
    const old = shots[painted.length - 1];
    const [under, over] = await Promise.all([old && picture(old.filmed.end), picture(shot.filmed.start)]);
    const bubbleOld = bubbleNow;
    const arrive =
      old &&
      film((c, t) => {
        heading(c, t < 0.5 ? old : shot);
        card(c, [[under, 1]], app, { line: 1 - t }); // two see-through shadows in one place would be darker
        faded(c, 1 - 4 * t, () => bubbleOld?.(c));
        card(c, [[over, 1]], { ...app, x: app.x + (stage.w - app.x + 40) * (1 - ease(t)) }, { lift: 1 - t });
      });
    const steps = [];
    for (const s of shot.steps) {
      const say = s.say && (await bubble(shot, s.start, { at: s.say.at ?? s.press, text: s.say.text }, look.bubble));
      const then = s.then && (await bubble(shot, s.end, s.then, look.bubble));
      const tap = s.press && placed(s.start.boxes[s.press], app, zoom);
      bubbleNow = then;
      steps.push({
        say: say && sheet(say),
        then: then && sheet(then),
        fast: s.fast > 1 && sheet((c) => speed(c, shot, `Sped up ${s.fast}×`)),
        tap: tap && sheet((c) => {
          for (const [radius, fill, line] of [[24, "transparent", styleOf(shot).line], [22, `${styleOf(shot).back}80`, "#fff"]]) {
            c.beginPath();
            c.arc(tap.x + tap.w / 2, tap.y + tap.h / 2, radius, 0, 7);
            Object.assign(c, { fillStyle: fill, strokeStyle: line, lineWidth: 2.5 });
            c.fill();
            c.stroke();
          }
        }),
      });
    }
    painted.push({ frame, steps, arrive });
  }

  // Both results side by side, when they stay large enough to read.
  const gap = 28;
  const panel = (look.width - 2 * look.edge - gap * (shots.length - 1)) / shots.length;
  const small = panel / viewport.w;
  const y = 116;
  const h = Math.min(viewport.h * small, stage.h - y - margin);
  // Both show the same part of the window, one that holds what the last bubbles point at.
  const marks = shots.map((s) => s.steps.at(-1)).flatMap(({ then, end }) => (then ? [end.boxes[then.at]] : []));
  const off = Math.min(viewport.h * small - h, Math.max(0, ...marks.map((b) => (b.y + b.h) * small + 48 - h)));
  if (shots.length < 2 || small < 0.75 || marks.some((b) => b.y * small < off)) return { stage, app, paper: sheet(paper), painted };
  const ends = await Promise.all(
    shots.map(async (shot, i) => {
      const r = { x: look.edge + i * (panel + gap), y, w: panel, h };
      const { end, then } = shot.steps.at(-1);
      return { shot, r, images: [await picture(shot.filmed.end), await picture(end.src)], draw: then && (await bubble(shot, end, then, look.bubbleEnd, { ...r, y: y - off }, small, r)) };
    }),
  ).catch(() => undefined); // a panel has less blank room than the clip, which is whole without it
  if (!ends) return { stage, app, paper: sheet(paper), painted };
  if (titled(document.createElement("canvas").getContext("2d")).measureText(claim).width > look.width - 2 * look.edge) throw new Error("the claim is too long for one line of the last picture: shorten it");
  const part = (c, t) => {
    const between = (from, to) => from + (to - from) * ease(t);
    const comes = 3 * t - 2;
    faded(c, comes, () => {
      titled(c).fillStyle = look.ink;
      c.fillText(claim, look.edge, 34);
      if (!look.plain && shots.some((s) => s.name === "before")) {
        c.save();
        c.translate(look.edge, 49);
        Object.assign(c, { strokeStyle: look.underline, lineWidth: wave.line, lineCap: "round" });
        c.stroke(new Path2D(wave.path));
        c.restore();
      }
      for (const { shot, r } of ends.slice(0, -1)) name(c, shot, r.x, y - 42);
    });
    const lead = ends.at(-1);
    faded(c, 1 - 4 * t, () => pace(c, lead.shot));
    name(c, lead.shot, between(look.edge, lead.r.x), between(nameTop, y - 42)); // passes behind the cards
    for (const [i, { r: to, images: [film, sharp], draw }] of ends.entries()) {
      const r = Object.fromEntries(["x", "y", "w", "h"].map((k) => [k, between(app[k], to[k])]));
      const front = i === ends.length - 1;
      card(c, t < 1 ? [[film, 1], [sharp, t]] : [[sharp, 1]], r, { tall: between(app.h, viewport.h * small), off: between(0, off), lift: front ? 4 * t * (1 - t) : 0, line: front ? 1 : t });
      for (const [bubbleOf, from, alpha] of [[draw, to, comes], [front && bubbleNow, app, 1 - 4 * t]]) {
        if (!bubbleOf) continue;
        faded(c, alpha, () => {
          c.translate(r.x, r.y);
          c.scale(r.w / from.w, r.w / from.w);
          c.translate(-from.x, -from.y);
          bubbleOf(c);
        });
      }
    }
  };
  const last = sheet((c) => {
    paper(c);
    part(c, 1);
  });
  return { stage, app, paper: sheet(paper), painted, last, parting: film(part) };
}

function cut(file) {
  rmSync(resolve(file).replace(/\.json$/, ".mp4"), { force: true }); // a failed cut leaves no old clip behind
  const { base, claim, shots, look } = load(file);
  const browser = openBrowser(`tada-cut-${process.pid}`);
  const page = `${base}.page-${process.pid}.html`;
  const files = [];
  try {
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>${fontsOf(look)}</style><body>${rough(scale)}<script>${readInk};window.done=(${paint})(${JSON.stringify({ claim, shots, look, wave, scale, frames: Math.round(move * fps) }).replaceAll("<", "\\u003c")}).catch((e)=>({error:e.message}))</script>`);
    browser(["open", pathToFileURL(page).href]);
    const { error, stage, app, paper, painted, last, parting } = browser(["eval", "window.done"]).result;
    if (error) throw new Error(`${file}: ${error}`);

    const inputs = [];
    const chain = [];
    const input = (...args) => {
      inputs.push(args);
      return inputs.length - 1;
    };
    const still = (data, seconds) => {
      const picture = `${base}.layer-${process.pid}-${files.length}.png`;
      writeFileSync(picture, data, "base64");
      files.push(picture);
      return input("-loop", "1", "-framerate", `${fps}`, "-t", `${seconds}`, "-i", picture);
    };
    const parts = shots.map((shot, s) => {
      const alone = !last && s === shots.length - 1;
      const windows = [];
      const lengths = shot.steps.map((step, i) => {
        const at = windows.at(-1)?.end ?? 0;
        const lead = step.say ? reading(step.say.text) + 0.1 : 0.3;
        const start = whole(lead + (step.press ? press : 0));
        const film = step.from === undefined ? 0 : whole((step.to - step.from) / step.fast);
        const opens = whole(start + (step.opens === undefined ? film : (step.opens - step.from) / step.fast));
        const hold = step.then ? opens + reading(step.then.text) + (alone && i === shot.steps.length - 1 ? 1 : 0) : 0;
        const length = whole(Math.max(start + film + 0.2, hold));
        windows.push({ i, from: at, start: at + start, rest: at + start + film, opens: at + opens, end: at + length });
        const source = input("-i", step.movie);
        chain.push(
          `[${source}]fps=${fps},trim=${span(step).join(":")},setpts=(PTS-STARTPTS)/${step.fast},fps=${fps}:round=up,tpad=start_mode=clone:start_duration=${start}:stop_mode=clone:stop_duration=${longest},trim=0:${length},scale=${app.w * 2}:${app.h * 2}:${colours},setsar=1[f${s}_${i}]`,
        );
        return length;
      });
      const seconds = whole(lengths.reduce((a, b) => a + b, 0));
      chain.push(`${lengths.map((_, i) => `[f${s}_${i}]`).join("")}concat=n=${lengths.length},pad=${stage.w * 2}:${stage.h * 2}:${app.x * 2}:${app.y * 2}[v${s}_0]`);
      const layers = [
        [painted[s].frame],
        ...windows.flatMap(({ i, from, start, rest, opens, end }) => {
          const { say, tap, then, fast } = painted[s].steps[i];
          const comes = from || (s && 0.001); // after the slide, so it fades in too
          return [[say, comes, start], [tap, start - press, start], [fast, start, rest], [then, opens, i === shot.steps.length - 1 ? undefined : end]].filter(([data]) => data);
        }),
      ];
      for (const [i, [data, from, to]] of layers.entries()) {
        const fades = [from && `,fade=t=in:st=${from}:d=${fade}:alpha=1`, to && `,fade=t=out:st=${to}:d=${fade}:alpha=1`].filter(Boolean).join("");
        chain.push(`[${still(data, seconds)}]format=gbrap${fades}[l${s}_${i}]`, `[v${s}_${i}][l${s}_${i}]overlay=format=gbrp:shortest=1[v${s}_${i + 1}]`);
      }
      chain.push(`[v${s}_${layers.length}]settb=1/${fps},setpts=N,format=gbrp[p${s}]`);
      return { label: `p${s}`, seconds };
    });
    const moving = (sheets) => {
      const set = `${base}.move-${process.pid}-${inputs.length}-`;
      for (const [i, data] of sheets.entries()) {
        const picture = `${set}${String(i).padStart(2, "0")}.png`;
        writeFileSync(picture, data, "base64");
        files.push(picture);
      }
      const label = `m${inputs.length}`;
      chain.push(`[${still(paper, move)}][${input("-framerate", `${fps}`, "-i", `${set.replaceAll("%", "%%")}%02d.png`)}]overlay=format=gbrp:shortest=1,settb=1/${fps},setpts=N,format=gbrp[${label}]`);
      return { label, seconds: move };
    };
    if (last) {
      const seconds = whole(reading(claim) + 0.4);
      chain.push(`[${still(last, seconds)}]settb=1/${fps},setpts=N,format=gbrp[last]`);
      parts.push({ label: "last", seconds });
    }
    const seconds = whole(parts.reduce((sum, p) => sum + p.seconds, 0));
    if (seconds > longest) throw new Error(`${seconds.toFixed(1)} s is too long, at most ${longest}: fewer steps, shorter words or a lower "slow"`);
    const row = parts.flatMap((p, i) => (i ? [moving(painted[i]?.arrive ?? parting), p] : [p]));
    chain.push(`${row.map((p) => `[${p.label}]`).join("")}concat=n=${row.length},scale=flags=accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv,format=yuv420p[out]`);
    const { status, stderr } = ffmpeg(
      [
        ...["-v", "error", "-y", ...inputs.flat(), "-filter_complex", chain.join(";"), "-map", "[out]", "-r", `${fps}`],
        ...["-c:v", "libx264", "-crf", "18", "-preset", "fast", "-movflags", "+faststart", "-an"],
        ...["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", `${base}.mp4`],
      ],
      120000,
    );
    if (status !== 0) {
      rmSync(`${base}.mp4`, { force: true });
      throw new Error(`ffmpeg failed: ${stderr.trim() || "it took over 2 minutes"}`);
    }
    return { out: `${base}.mp4`, seconds: whole(row.reduce((sum, p) => sum + p.seconds, 0)) };
  } finally {
    browser(["close"]);
    for (const f of [page, ...files]) rmSync(f, { force: true });
  }
}

try {
  const [file] = process.argv.slice(2);
  if (!file || !/^[^.]+\.json$/.test(basename(file))) throw new Error("usage: cut.mjs <spec.json>, no other dot in the name");
  const { out, seconds } = cut(file);
  console.log(`${out}  ${seconds.toFixed(1)} s`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
