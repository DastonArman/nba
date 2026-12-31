/** Every account screen, drawn from made-up people, for the browser checks and the pictures. */
import { faceBox } from "../src/passkey";
import { accountHtml, devicesHtml, faceHtml, friendAccountHtml, googleHtml, friendHtml, friendsHtml, passwordHtml } from "../src/account";
import { readFileSync } from "node:fs";
import { starsHtml } from "../src/mystars";
import { ALERT_CSS } from "../src/alerts";
import { withStep, type StepName } from "../src/nopass";
import type { Friend } from "../src/people";
import { invited, privacyPage, signInPage, withSignIn } from "../src/signin";
import { back, loginPage, nav, page } from "../src/ui";
const day = 86400, INAPP = { app: "Instagram", ios: true, to: `/join/${"a".repeat(43)}` };
export async function accountPages(home: () => Response | Promise<Response>, ask: () => Response, alerts: { html: string; script: string } | null): Promise<Record<string, Response>> {
  const t = Math.floor(Date.now() / 1000), f = (n: number, name: string, state: Friend["state"], asked = 0, week = 0): Friend => ({ id: `v:f:${String(n).padStart(16, "0")}`, name, state, at: t - n * day, asked, week });
  const all = [f(1, "Sam Lee", "waiting"), f(2, "Alexandria Constantinopoulos-Whitaker", "waiting"), f(3, "Jordan Diaz", "in", 14, 11), f(4, "Priya Shah", "in"), f(5, "Alex", "blocked", 3)], link = [{ id: "abc", seats: 4, taken: 1, expires_at: t + 7 * day - 60, url: "https://dastonarman.com/join/x" }], me = { id: "daston", name: "Daston" };
  return {
    account: accountHtml("Daston", { friends: "2 waiting", alerts: true, places: 2, face: { name: "Face ID", n: 1 }, google: { made: t - 9 * day, used: t }, pw: false, other: "Deanna" }), accountcf: accountHtml("Deanna", { friends: null, alerts: true, places: 1, face: { name: "Face ID", n: 1 }, pw: true, other: "Daston" }), accountdeanna: accountHtml("Deanna", { friends: null, alerts: true, places: 1, face: { name: "Face ID", n: 0 }, google: "none", pw: true, other: "Daston" }), accountfriend: friendAccountHtml("Sam Lee", 12),
    accountalerts: page("Alerts", `${nav("none")}${back("/account", "Back")}<h1>Alerts on this phone</h1>${alerts?.html ?? ""}`, { css: ALERT_CSS, script: alerts?.script }),
    accountstars: starsHtml(JSON.parse(readFileSync("scripts/fixtures/stars-dec31.json", "utf8"))),
    accountfriends: friendsHtml(all, link), accountempty: friendsHtml([], []), accountone: friendHtml(all[2], [{ question: "Is Wemby the best player in the league?", at: t - 3600 }, { question: "Why are the Thunder losing so much?", at: t - day }]),
    accountpassword: passwordHtml("daston", me, { id: "deanna", name: "Deanna" }), accountother: passwordHtml("daston", { id: "deanna", name: "Deanna" }, null, { ok: false, text: "That’s not the password you use now. Nothing was changed." }),
    accountdevices: devicesHtml([{ ref: "a".repeat(16), device: "iPhone", made: t, seen: t, here: true }, { ref: "b".repeat(16), device: "Mac", made: t - 9 * day, seen: t - day, here: false }, { ref: "c".repeat(16), device: null, made: t - 99 * day, seen: t - 40 * day, here: false }], [{ ref: "d".repeat(16), name: "Claude", at: t - 3 * day, used: t }], "Google"),
    accountgoogle: googleHtml({ made: t - 9 * day, used: t }, true, false), accountgooglenone: googleHtml(null, false, true), accountpasswordoff: passwordHtml("daston", me, null, null, true), accountfacenew: faceHtml("Face ID", "daston", [], "nothing"), accountfacegoogle: faceHtml("Face ID", "daston", [], "google"), ...Object.fromEntries(await Promise.all((["link", "offer", "stop"] as StepName[]).map(async (step) => [`step${step}`, await withStep(await home(), { step, here: step === "stop", keys: step !== "offer" }, "Face ID")]))), steplinkpw: await withStep(await home(), { step: "link", here: false, keys: false }, "Face ID"),
    accountface: faceHtml("Face ID", "daston", [{ ref: "a".repeat(16), device: "iPhone", made: t - 9 * day, used: t }, { ref: "b".repeat(16), device: "Mac", made: t, used: null }]), accountfaceoff: faceHtml("Face ID", "daston", []), signinface: signInPage({ pw: true, face: faceBox("Face ID") }), loginface: loginPage("", true, faceBox("Face ID")),
    privacy: privacyPage(), signin: signInPage(), signingoogle: signInPage({ pw: true, users: [], face: faceBox("Face ID") }), signinpassword: signInPage({ pw: true, err: "Wrong name or password." }), signinmany: signInPage({ pw: true, err: "Too many tries. Wait 15 minutes." }),
    guesthome: await withSignIn(await home(), false), guestinvited: await invited(await withSignIn(await home(), false), "invited"), guestask: await withSignIn(ask(), false), guestinapp: await invited(await withSignIn(await home(), false, INAPP), "invited", INAPP.to), guestwaiting: await withSignIn(await home(), true),
  };
}
