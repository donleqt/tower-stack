// A phone that gets a push: a lock screen with the alert, and the push itself for an installed web app.
//
//   import { arrive, fakePush, lockScreen, sendPush } from "<skill>/stages/phone.mjs";
//   open: async ({ openPage }) => {
//     const app = await openPage({ time, view });
//     await fakePush(app);                    // before the app loads: it can subscribe, nothing leaves this computer
//     await app.page.goto(APP);               // then turn alerts on, as a user does
//     await sendPush(app, { title: "…" });    // what the app's server would send
//     const lock = await openPage({ time, view });
//     await lockScreen(lock.page, { app: "Name", body: "…", icon: "/path/icon.png", title: "…" });  // the words the app really sends
//     return lock;
//   }
//   act: async ({ page, play }) => { await arrive(page); await play(0.6); }   // the alert comes in; its id is `alert`
import fs from "node:fs";

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

export const lockScreen = (page, { app, body, icon, title }) =>
  page.setContent(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;height:100vh;overflow:hidden;font-family:system-ui,sans-serif;color:#fff;text-align:center;background:linear-gradient(170deg,#33415c,#141a28 70%)}
#date{padding-top:84px;font-size:18px;opacity:.85}#time{font-size:92px;font-weight:300}
#alert{display:flex;gap:14px;align-items:center;margin:40px 14px 0;padding:18px;border-radius:24px;background:#fff;color:#1c1b19;text-align:left;font-size:16px;opacity:0;transform:translateY(-30px);transition:.35s ease-out}
#alert.on{opacity:1;transform:none}#alert img{width:44px;height:44px;border-radius:12px}small{display:block;color:#66625a;font-size:13px}b{display:block;font-size:17px;margin:2px 0}
</style><div id="date"></div><div id="time"></div><div id="alert"><img src="data:image/${icon.endsWith("svg") ? "svg+xml" : "png"};base64,${fs.readFileSync(icon, "base64")}" alt=""><div><small>${escape(app)} · now</small><b>${escape(title)}</b>${escape(body)}</div></div>
<script>const now=new Date();date.textContent=now.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});time.textContent=now.getHours()+":"+String(now.getMinutes()).padStart(2,"0")</script>`);
export const arrive = (page) => page.evaluate(() => document.querySelector("#alert").classList.add("on"));

export const fakePush = async ({ context, page }) => {
  await context.grantPermissions(["notifications"]);
  await page.addInitScript(() => {
    if (!window.PushManager) return;
    const read = () => {
      const key = JSON.parse(localStorage.getItem("film-push") ?? "null");
      return key && {
        endpoint: "https://push.example.com/device",
        options: { applicationServerKey: Uint8Array.from(key).buffer },
        toJSON: () => ({ endpoint: "https://push.example.com/device", keys: { auth: "a", p256dh: "p" } }),
        unsubscribe: () => Promise.resolve(true),
      };
    };
    PushManager.prototype.getSubscription = () => Promise.resolve(read());
    PushManager.prototype.subscribe = ({ applicationServerKey: key }) => {
      const bytes = typeof key === "string" ? Uint8Array.from(atob(key.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0)) : new Uint8Array(key.buffer ?? key);
      localStorage.setItem("film-push", JSON.stringify([...bytes]));
      return Promise.resolve(read());
    };
  });
};

/** Gives `data` to the app's own service worker, as its push event. */
export const sendPush = async ({ context, page }, data) => {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  await worker.evaluate(() => {
    PushManager.prototype.getSubscription = () => Promise.resolve({ endpoint: "https://push.example.com/device" });
  });
  const session = await context.newCDPSession(page);
  const registered = new Promise((resolve) => {
    session.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId));
  });
  await session.send("ServiceWorker.enable");
  await session.send("ServiceWorker.deliverPushMessage", { data: JSON.stringify(data), origin: new URL(page.url()).origin, registrationId: await registered });
};
