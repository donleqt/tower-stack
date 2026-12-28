// Counts the text and icon pixels of the app in any rectangle, so a label never covers them.
export function readInk(img, { crop, viewport }) {
  const [w, h] = [Math.ceil(crop.w), Math.ceil(crop.h)];
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const k = img.naturalWidth / viewport.w;
  ctx.drawImage(img, crop.x * k, crop.y * k, crop.w * k, crop.h * k, 0, 0, crop.w, crop.h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const edge = (i, j) => [0, 1, 2].some((c) => Math.abs(data[i + c] - data[j + c]) > 16);
  const across = new Uint8Array(w * h); // colour changes from the pixel above: horizontal edges
  const down = new Uint8Array(w * h); // colour changes from the pixel to the left: vertical edges
  for (let y = 1; y < h; y++) {
    for (let x = 1; x < w; x++) {
      const i = y * w + x;
      across[i] = edge(i * 4, (i - w) * 4);
      down[i] = edge(i * 4, (i - 1) * 4);
    }
  }
  const borders = countIn(across, down);
  // Long straight edges are borders and backgrounds, which a label may cross if it must.
  const dropLong = (map, step, starts, length, limit) => {
    for (const start of starts) {
      for (let from = 0, at = 0; at <= length; at++) {
        if (at < length && map[start + at * step]) continue;
        if (at - from >= limit) for (let j = from; j < at; j++) map[start + j * step] = 0;
        from = at + 1;
      }
    }
  };
  dropLong(across, 1, Array.from({ length: h }, (_, y) => y * w), w, 100);
  dropLong(down, w, Array.from({ length: w }, (_, x) => x), h, 40);
  let light = 0;
  for (let i = 0; i < data.length; i += 4) light += data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1;
  return { text: countIn(across, down), any: borders, dark: light / (w * h) < 100 };

  function countIn(a, b) {
    const sums = new Uint32Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        sums[(y + 1) * (w + 1) + x + 1] = (a[i] | b[i]) + sums[y * (w + 1) + x + 1] + sums[(y + 1) * (w + 1) + x] - sums[y * (w + 1) + x];
      }
    }
    return (r, mx, my) => {
      const [x1, x2] = [r.x - mx, r.x + r.w + mx].map((x) => Math.round(Math.min(w, Math.max(0, x))));
      const [y1, y2] = [r.y - my, r.y + r.h + my].map((y) => Math.round(Math.min(h, Math.max(0, y))) * (w + 1));
      return sums[y2 + x2] - sums[y1 + x2] - sums[y2 + x1] + sums[y1 + x1];
    };
  }
}
