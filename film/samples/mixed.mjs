// The same app on two sizes: a wide screen, both together, then the phone.
import wide from "./wide.mjs";
import phone from "./phone.mjs";

const { url } = wide;
const pages = {};

export default {
  ...wide,
  open: async ({ openPage }) => {
    const stage = await openPage({ url, view: wide.view });
    Object.assign(pages, { phone: (await openPage({ url, view: phone.view })).page, wide: stage.page });
    return stage;
  },
  steps: [
    wide.steps[1],
    { say: "Your laptop and your phone, side by side.", act: ({ use }) => use(pages.wide, pages.phone) },
    {
      ...phone.steps[1],
      act: async (tools) => {
        await tools.use(pages.phone);
        await phone.steps[1].act({ ...tools, page: pages.phone });
      },
    },
  ],
};
