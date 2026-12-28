// The same app on a phone. A view that is higher than wide gets the phone layout.
import wide from "./wide.mjs";

export default {
  ...wide,
  view: { height: 844, scale: 3, width: 390 },
  steps: [
    { say: "Open it, and see what is thirsty." },
    {
      say: "Watered it? Swipe, and it is done.",
      zoom: "li:first-child",
      act: async ({ page, swipe, until }) => {
        await until(0.3);
        await swipe(page.getByRole("listitem").first(), [200, 0], { at: [0.2, 0.5] });
      },
      rest: 0.5,
    },
  ],
};
