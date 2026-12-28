import { inflateSync } from "node:zlib";

// Compares two pictures, given as base64 PNG, or one part of them. The same screen can differ
// by an invisible shade or two from shot to shot. `part` is in css pixels of a window `of` wide.
export function looksSame(a, b, part) {
  if (a === b) return true;
  const [one, two] = [a, b].map(pixels);
  if (one.width !== two.width || one.height !== two.height || one.size !== two.size) return false;
  const { x, y, w, h, of } = part ?? { x: 0, y: 0, w: one.width, h: one.height, of: one.width };
  const [left, top, wide, high] = [x, y, w, h].map((v) => Math.round((v * one.width) / of));
  const row = one.width * one.size;
  const [from, to] = [Math.max(left, 0) * one.size, Math.min(left + wide, one.width) * one.size];
  for (let line = Math.max(top, 0); line < Math.min(top + high, one.height); line++)
    for (let i = line * row + from; i < line * row + to; i++) if (Math.abs(one.data[i] - two.data[i]) > 3) return false;
  return true;
}

// Read here, since a browser for it takes seconds.
function pixels(base64) {
  const png = Buffer.from(base64, "base64");
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  const size = { 2: 3, 6: 4 }[png[25]];
  if (png[24] !== 8 || !size || png[28]) throw new Error("not a plain 8-bit PNG");
  const parts = [];
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12)
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  const raw = inflateSync(Buffer.concat(parts));
  const row = width * size;
  const data = new Uint8Array(row * height);
  for (let line = 0; line < height; line++) {
    const filter = raw[line * (row + 1)];
    for (let i = 0; i < row; i++) {
      const at = line * row + i;
      const left = i < size ? 0 : data[at - size];
      const up = line ? data[at - row] : 0;
      const corner = line && i >= size ? data[at - row - size] : 0;
      data[at] = raw[at + line + 1] + [0, left, up, (left + up) >> 1, filter === 4 && nearest(left, up, corner)][filter];
    }
  }
  return { width, height, size, data };
}

function nearest(left, up, corner) {
  const [l, u, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
  if (l <= u && l <= c) return left;
  return u <= c ? up : corner;
}
