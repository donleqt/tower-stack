import { readFileSync } from "node:fs";

// Every look setting. Change one, then run `node bench.mjs` to see it on all samples.
const hand = {
  family: "Hand", // of the claim
  noteFamily: "Hand", // of names and notes
  width: 830, // the size GitHub shows a picture in a pull request
  dim: 0.15, // 0 to 1: how dark everything but the targets gets, in a shot that asks for it
  dimDark: 0.25, // the same, on a dark screen
  lit: 1, // space between a target and the tip of its note
  before: { back: "#e3d5bd", text: "#4a3d2c", line: "#8f7d62", lineWidth: 2, shadow: [3, 7, "rgb(35 33 31/.28)"], tilt: -1.5 }, // a shot's name and its notes are one colour
  after: { back: "#2f6fe0", text: "#fff", line: "#fff", lineWidth: 2.5, shadow: [2, 3, "rgb(0 0 0/.18)"], tilt: 1.2 }, // every shot not named "before"
  gap: "#d6246e", // a measured gap between two elements
  padding: "#0f766e", // measured padding inside one
  ink: "#23211f",
  underline: "#e3d5bd", // the wavy line under a claim, which tells it from the pull request's own headings
  paper: "#fff",
  edgeLine: "transparent", // round the app; a drawn one looks like a part of the app
  shadow: [[1, 3, "rgb(35 33 31/.1)"], [10, 28, "rgb(35 33 31/.16)"]], // under it: down, blur, colour
  night: { ink: "#f0f6fc", paper: "#0d1117", shadow: [[10, 30, "rgb(0 0 0/.4)"]] }, // GitHub's dark theme
  speed: "#57534a", // "Slowed down 6×" in a clip
  title: 23,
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
  shotGap: 34,
  bubble: 21, // text of a speech bubble in a clip
  bubbleEnd: 17, // the same, in the last picture
  clipHeight: 640, // the tallest GitHub shows a clip
  clipZoom: 1.16, // a phone may show larger than life
  minZoom: 0.75, // as many shots side by side as fit without shrinking them further than this
};

// What a spec with `"look": "<name>"` changes. `clean` allows no notes, `plain` draws straight: a dot by a name, a line and a dot from a note.
const looks = {
  clean: {
    clean: true,
    edgeLine: "#d9d9d9",
    shadow: [],
    night: { ...hand.night, shadow: [] },
    title: 26,
  },
  pro: {
    plain: true,
    family: "Geist",
    noteFamily: "Geist Mono",
    before: { back: "#6b6b6b", text: "#fff", line: "#fff", lineWidth: 2, shadow: [2, 5, "rgb(0 0 0/.1)"], dot: "#a1a1a1" },
    after: { back: "#0070f3", text: "#fff", line: "#fff", lineWidth: 2.5, shadow: [2, 5, "rgb(0 60 140/.2)"], dot: "#0070f3" },
    shadow: [[0, 1, "rgb(0 0 0/.08)"], [1, 3, "rgb(0 0 0/.06)"], [8, 24, "rgb(0 0 0/.07)"]],
    night: { ink: "#ededed", paper: "#0d1117", shadow: [[10, 30, "rgb(0 0 0/.4)"]] },
    title: 24,
    bubble: 18,
    bubbleEnd: 15,
  },
};

const data = (file) => readFileSync(new URL(file, import.meta.url), "base64");
const face = (family, file, range) => `@font-face{font-family:"${family}";font-weight:400 800;src:url(data:font/woff2;base64,${data(`fonts/${file}.woff2`)});unicode-range:${range}}`;

const ranges = {
  "latin-ext": "U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF",
  vietnamese: "U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB",
  latin: "U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
};
const files = { Hand: ["latin-ext", "vietnamese", "latin"], Geist: ["geist-latin-ext", "geist-vietnamese", "geist-latin"], "Geist Mono": ["geist-mono-latin"] };

// For the head of a page: Shantell Sans as Hand, Geist and Geist Mono, whose licences are in `fonts`. A letter Geist Mono lacks comes from the claim's font.
export const fontsOf = ({ family, noteFamily }) =>
  [...new Set([family, noteFamily])].flatMap((name) => files[name].map((file) => face(name, file, ranges[Object.keys(ranges).find((r) => file.endsWith(r))]))).join("");

// For the body of a page: the filter that gives a note its hand-drawn edge. A canvas counts its own pixels, `scale` to one of the page's.
export const rough = (scale = 1) =>
  `<svg width="0" height="0" style="position:absolute"><filter id="rough" x="-5%" y="-20%" width="110%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="${0.022 / scale}" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="${5 * scale}"/></filter></svg>`;

export const wave = { path: "M3 7c22-5 40-4 60-2s36 3 56 0 32-3 48-1", width: 170, height: 12, line: 3.5 }; // the line under a claim

export default function lookOf({ look }, file) {
  if (look === undefined) return hand;
  if (!Object.hasOwn(looks, look)) throw new Error(`${file}: there is no look "${look}", use ${Object.keys(looks).join(" or ")}, or leave it out`);
  return { ...hand, ...looks[look] };
}
