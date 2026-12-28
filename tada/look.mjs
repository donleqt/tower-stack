import { readFileSync } from "node:fs";

// Every look setting. Change one, then run `node bench.mjs` to see it on all samples.
const warm = {
  width: 830, // the size GitHub shows a picture in a pull request
  dim: 0.15, // 0 to 1: how dark everything but the targets gets, in a shot that asks for it
  dimDark: 0.25, // the same, on a dark screen
  ring: 2, // line round a target
  lit: 4, // space between a target and its line
  accent: "#2563eb", // labels and lines; pick a colour the app does not use
  quiet: "#57534a", // the same, in a "before" shot
  gap: "#d6246e", // a measured gap between two elements
  padding: "#0f766e", // measured padding inside one
  ink: "#1a1a1a",
  inkShadow: "none",
  paper: "#faf9f6",
  edgeLine: "#d6d1c6", // round the app
  shadow: "0 4px 16px rgb(60 50 30/.1)", // under it
  badge: ["#d0defc", "#1d4ed8"], // a shot's name: back and text
  badgeBefore: ["#e9e5dc", "#57534a"],
  speed: "#57534a", // "Slowed down 6×" in a clip
  title: 21,
  text: 14,
  measureText: 13,
  labelWidth: 250, // widest label
  labelGap: 8, // target to label
  pointer: 13, // the same, with room for a pointer
  reach: 160, // longest pointer
  pad: 20, // app shown round the crop
  tail: 72, // blank app kept below the last thing in the shots, room for a note
  tallest: 2.4, // times the width: a reviewer scrolls past a longer picture
  edge: 32, // paper round everything
  shotGap: 28,
  bubble: 21, // text of a speech bubble in a clip
  bubbleEnd: 17, // the same, in the last picture
  clipHeight: 640, // the tallest GitHub shows a clip
  clipZoom: 1.16, // a phone may show larger than life
  minZoom: 0.75, // as many shots side by side as fit without shrinking them further than this
};

// What a spec with `"look": "<name>"` changes. `photo` covers the paper, `clean` allows no notes.
const looks = {
  clean: {
    clean: true,
    paper: "#fff",
    edgeLine: "#d9d9d9",
    shadow: "0 0 transparent",
    title: 26,
  },
  peaks: {
    photo: "peaks.jpg",
    photoTop: 0.35, // 0 to 1: how much of what a short picture cuts off goes at the top; the sky is darker there
    ink: "#fff",
    inkShadow: "0 0 3px rgb(10 20 60/.45),0 1px 14px rgb(10 20 60/.7)", // keeps a claim readable on pale sky
    speed: "#fff",
    edgeLine: "rgb(20 30 70/.16)",
    shadow: "0 16px 38px rgb(10 15 50/.34),0 3px 8px rgb(10 15 50/.18)",
    badge: ["#fff", "#1d4ed8"],
    badgeBefore: ["rgb(255 255 255/.88)", "#4a463e"],
  },
};

export default function lookOf({ look }, file) {
  if (look === undefined) return warm;
  if (!Object.hasOwn(looks, look)) throw new Error(`${file}: there is no look "${look}", use ${Object.keys(looks).join(" or ")}, or leave it out`);
  const { photo } = looks[look];
  return { ...warm, ...looks[look], photo: photo && `data:image/jpeg;base64,${readFileSync(new URL(`photos/${photo}`, import.meta.url), "base64")}` };
}
