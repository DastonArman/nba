/**
 * Leaving the password behind, one card at a time on home, for Daston and Deanna only (his card "Yes, build it", Dec 29 2026: "Google the first time, Face ID after that"; the screens are the mocks he picked).
 * The order is by itself: link a Google account, sign in with it once (once is enough by way of Cloudflare, with nothing to link), turn on Face ID, turn the password off. Each card names the one next thing and can wait. Nothing here decides who gets in: every tap is checked in src/homelink.ts, src/passkey.ts and src/auth.ts.
 */
import { cameThrough, googleMode } from "./access";
import { deviceOf, offerOf, passwordOn } from "./auth";
import { googleReady } from "./google";
import { linkOf } from "./homelink";
import type { Env } from "./ingest";
import { caught } from "./log";
import { FACE_JS, facesOf, faceSite } from "./passkey";
import { accountsOn } from "./people";
import { G, withCards } from "./signin";

export type StepName = "link" | "offer" | "stop";
/** `here` = this kind of device has a key of theirs, so its sign-in page leads to Face ID (Apple hands a key to all of one person's devices). `keys` = there is one anywhere. */
export interface Step { step: StepName | null; here: boolean; keys: boolean }

/** What is next for this person on this device. A failure shows home without a card. */
export async function stepOf(req: Request, env: Env, url: URL, who: string): Promise<Step | null> {
  if (!googleReady(env, url) || !faceSite(env, url)) return null;
  try {
    const [on, link, keys, pw, offer, cf, came] = await Promise.all([accountsOn(env), linkOf(env, who), facesOf(env, who), passwordOn(env, who), offerOf(req, env, who), googleMode(env), cameThrough(env, who)]), here = keys.some((k) => k.device === deviceOf(req));
    const step = !on ? null : offer && !here ? "offer" : !link && cf !== "on" && (pw || keys.length) ? "link" : (link?.used || came) && pw && here ? "stop" : null; // without accounts switched on nobody can come back in with Google; by way of Cloudflare there is nothing to link
    return { step, here, keys: keys.length > 0 };
  } catch (e) { caught("sign-in card")(e); return null; }
}

/** The way to Google to link an account, after Face ID, or the password while there is no Face ID. Used by the card on home and by the Account page. Always a POST: src/app.ts turns a form that would GET into an address, and a password must never stand in one. */
export const linkForm = (keys: boolean, words = "Continue with Google") => `<form class="pf" data-link method="post" action="/account/google" novalidate>${keys ? "" : `<input type="password" name="now" placeholder="Your password" aria-label="Your password" required autocomplete="current-password">`}<button class="wd g">${G}${words}</button><p class="fine" role="status"></p></form>`;
/** One tap, one thing: what it does, and its words in the line under the button. Needs FACE_JS. */
export const NOPASS_JS = `const nopass=(f,t)=>{const p=f.querySelector(".fine");p.textContent=t||"";p.classList.toggle("bad",!!t)};
when(document,"submit",async e=>{const f=e.target;if(!f.matches?.("[data-link]"))return;e.preventDefault();const b=f.querySelector("button"),i=f.elements.now;if(b.disabled)return;if(i&&!i.value)return nopass(f,"Type your password first.");if(!i&&!face.can)return nopass(f,"This browser can’t do it. Try Safari.");b.disabled=true;nopass(f);
let how=i?i.value:await face.prove("link"),t=!how?"":!i&&typeof how==="string"?how:await face.google(how);if(t!==""||!how){nopass(f,t);b.disabled=false}});
when(document,"click",async e=>{const b=e.target.closest?.("[data-off]");if(!b||b.disabled)return;const f=b.parentNode;b.disabled=true;nopass(f);const a=await face.prove("nopw");let t=typeof a==="string"?a:"";
if(a&&typeof a==="object"){try{const r=await fetch("/account/password/stop",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({face:a})}),j=await r.json().catch(()=>({}));if(r.ok){if(!f.closest("#sheet"))return location.replace("/account");const q=f.parentNode;q.innerHTML='<h3>Your password is off</h3><p>There’s nothing left to remember.</p>';const o=document.createElement("button");o.type="button";o.className="wd";o.dataset.shut="";o.textContent="OK";q.append(o);return}t=j.error||"Something went wrong. Try again."}catch(x){t="Couldn’t reach the site. Check your signal."}}
nopass(f,t);b.disabled=false});`;
/** Turning the password off. On home and on the Password page. */
export const offForm = `<div class="pf"><button type="button" class="wd" data-off>Turn off my password</button><p class="fine" role="status"></p></div>`;

const later = (w: string) => `<button type="button" class="wd lt" data-shut>${w}</button>`;
/** Home with the card for the next step on it. A card comes up by itself at most once a week, the Face ID one once per sign-in: "Later" is an answer. */
export async function withStep(res: Response, s: Step | null, name: string): Promise<Response> {
  if (!s || (!s.step && !s.here)) return res;
  const face = `try{localStorage.setItem("nbaFace","1")}catch(x){}`; if (!s.step) return withCards(res, [], { js: face });
  const CARD: Record<StepName, [string, string]> = {
    link: ["Your password is going away", `<p>From now on you sign in with Google or ${name}. Pick the Google account you want to use here.</p>${s.keys ? "" : "<p>Type your password one last time, so we know it’s you.</p>"}${linkForm(s.keys)}${later("Later")}`],
    offer: [`Use ${name} next time?`, `<p>You won’t have to pick your Google account again on this device.</p><div class="pf"><button type="button" class="wd" data-face>Turn on ${name}</button><p class="fine" role="status"></p></div>${later("Not now")}`],
    stop: ["You don’t need a password any more", `<p>Google and ${name} both work. With your password off, nobody can guess it.</p>${offForm}${later("Later")}`],
  };
  const js = `${s.here ? face : ""}${FACE_JS}${NOPASS_JS}
when(document,"click",async e=>{const x=e.target.closest?.("#sheet [data-shut]");if(x)return document.querySelector("#sheet .grab").click();const b=e.target.closest?.("[data-face]");if(!b||b.disabled)return;const f=b.parentNode;b.disabled=true;nopass(f);const t=await face.add();if(t==="")return document.querySelector("#sheet .grab").click();nopass(f,t);b.disabled=false});
{const k="nbaStep:${s.step}",now=Date.now();let at=0;try{at=+localStorage.getItem(k)||0}catch(x){}if(now-at>${s.step === "offer" ? 600_000 : 7 * 86400_000}&&(${s.step === "stop"}||${s.step === "link" && !s.keys}||face.can)){try{localStorage.setItem(k,now)}catch(x){}document.getElementById("np-step").click()}}`;
  return withCards(res, [["np-step", ...CARD[s.step]]], { js, css: "[id^=np-]{display:none}.pf .fine{min-height:20px}.pf input[type=password]{height:52px;border-radius:16px;margin-top:12px;width:100%}" });
}
