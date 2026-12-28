// A made-up app on a wide screen. Copy this file to start a video.
export default {
  url: new URL("demo.html", import.meta.url).href,
  view: { height: 600, scale: 3, width: 1200 },
  look: {
    accent: "#1f7a45",
    background: "linear-gradient(135deg, #12633a, #0b3d4a)",
    icon: new URL("icon.svg", import.meta.url).href,
  },
  intro: { say: "Fern tells you which plants need water today.", text: "Plant reminders", title: "Know which plants\nneed water today." },
  steps: [
    { say: "Open it, and see what is thirsty." },
    {
      say: "Add a plant by its name.",
      zoom: "header, form",
      act: async ({ click, page, press, type, until }) => {
        await until(0.2);
        await click(page.getByRole("button", { name: "Add plant" }));
        await type("Orchid");
        await press("Enter");
      },
    },
    {
      say: "Watered it? One click, and it is done.",
      zoom: "li:first-child",
      act: async ({ click, page, until }) => {
        await until(0.4);
        await click(page.getByRole("button", { name: "Water" }).first());
      },
      rest: 0.5,
    },
  ],
  outro: { say: "Fern. Happy plants, no spreadsheet.", text: "Free to use", title: "Fern. Happy plants." },
};
