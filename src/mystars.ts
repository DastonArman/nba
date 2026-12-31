/**
 * Daston's own list of each team's stars, in his order: `/account/stars`, for the two of them. "I'm def gonna work on the list of "stars" for each team and their exact order since this now shows on the main page"
 * (Dec 31 2026). All 30 teams as home shows them; a tap on one opens its players, and they are tapped in order, four at most. Every tap is saved at once, and home follows.
 * What a list does to the rules, and when a trade changes it, is `ownStars` in src/stars.ts. Taking everyone out gives the team back to the rules.
 */
import type { Env } from "./ingest";
import { dotOf } from "./gamelist";
import { caught } from "./log";
import { poster } from "./playerart";
import { teamNick } from "./rows";
import { shortNames } from "./shortnames";
import { MEN_KEY, MOST, OWN_KEY, saveStars, todaysStars, type Listed, type Own } from "./stars";
import { back, esc, nav, page } from "./ui";

export interface StarTeam { id: string; name: string; /** who shows today, in order */ on: number[]; /** the whole roster, best known first */ men: Listed[] }

const HOW = `Tap in order, up to ${["", "one", "two", "three", "four"][MOST]}.`;
const CSS = `.st1{display:block;width:100%;min-height:58px;padding:0;margin:0;background:none;color:var(--fg);border:0;border-top:1px solid var(--line);border-radius:0;text-align:left;font-weight:400}.st1>span{display:flex;align-items:center}.st1 .t{flex:none;margin-right:10px}.st1 b{flex:none;width:112px;font-size:16px;font-weight:600}.st1 .fs{display:flex;gap:6px;flex:1;min-width:0}.st1:active{opacity:.55}.sts{margin-top:18px;border-bottom:1px solid var(--line)}
.pks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:14px 6px;margin-top:18px}.pks button{position:relative;min-width:0;padding:0;margin:0;background:none;border-radius:0;color:var(--mut);font-size:14px;font-weight:500;line-height:1.3}.pks button svg{display:block;margin:0 auto 6px;opacity:.5}.pks button span{display:block;white-space:normal;overflow-wrap:anywhere}
.pks button[aria-pressed=true]{color:var(--fg);font-weight:700}.pks button[aria-pressed=true] svg{opacity:1}.pks i{display:none;position:absolute;top:-4px;left:calc(50% + 14px);width:24px;height:24px;border-radius:50%;background:var(--fg);color:#fff;font-size:14px;font-weight:700;line-height:24px;font-style:normal;box-shadow:0 0 0 2px #fff}.pks button[aria-pressed=true] i{display:block}
.how{position:sticky;bottom:calc(-34px - env(safe-area-inset-bottom));background:#fff;padding:12px 0 calc(20px + env(safe-area-inset-bottom));margin:8px 0 calc(-34px - env(safe-area-inset-bottom));text-align:center}#sheet .how p{max-width:none;margin:0 0 10px;font-size:14px;line-height:20px;height:20px;color:var(--mut);white-space:nowrap}.how .wd{margin:0}@media(max-width:350px){.st1 b{width:92px}.st1 .fs{gap:4px}}`;

const card = (t: StarTeam) => { const called = shortNames(t.men.map((m) => m.name));
  return `<h3>${esc(t.name)}</h3><div class="pks" data-team="${esc(t.id)}">${t.men.map((m) => { const n = t.on.indexOf(m.pid) + 1; return `<button type="button" data-p="${m.pid}" aria-pressed="${n > 0}" aria-label="${esc(m.name)}">${poster({ pid: m.pid, team: t.id }, 64, true, true)}<i>${n || ""}</i><span>${esc(called.get(m.name) ?? m.name)}</span></button>`; }).join("")}</div><div class="how"><p role="status">${HOW}</p><button type="button" class="wd" data-shut>Done</button></div>`; };

/** The order lives in the numbers on the faces, in the open card and in the template it came from alike, so closing and opening it again shows the same. */
const JS = `const sh=document.getElementById("sheet"),of=r=>[...r.querySelectorAll("[data-p]")].filter(b=>b.ariaPressed==="true").sort((a,b)=>a.children[1].textContent-b.children[1].textContent).map(b=>b.dataset.p);
const show=(r,l)=>r.querySelectorAll("[data-p]").forEach(b=>{const n=l.indexOf(b.dataset.p)+1;b.ariaPressed=String(n>0);b.children[1].textContent=n||""});
const next=new Map();let busy=0;const save=async()=>{if(busy)return;busy=1;while(next.size){const[t,l]=next.entries().next().value;next.delete(t);let ok=0;try{ok=(await fetch("/account/stars",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({team:t,pids:l.map(Number)}),keepalive:true})).ok}catch{}if(!ok&&!next.has(t)){const p=sh.querySelector('[data-team="'+t+'"]')?.parentNode.querySelector(".how p");if(p)p.textContent="Not saved. Check your signal."}}busy=0}; // one at a time, so home never ends on an older list
when(document,"click",e=>{if(e.target.closest?.("[data-shut]"))return sh.querySelector(".grab").click();const b=e.target.closest?.("#sheet .pks [data-p]");if(!b)return;const box=b.closest(".pks"),t=box.dataset.team,say=box.parentNode.querySelector(".how p"),l=of(box),i=l.indexOf(b.dataset.p);
if(i<0&&l.length>=${MOST}){say.textContent="${["", "One", "Two", "Three", "Four"][MOST]} at most. Take one out first.";return}say.textContent=${JSON.stringify(HOW)};i<0?l.push(b.dataset.p):l.splice(i,1);show(box,l);
const row=document.getElementById("t"+t);show(row.nextElementSibling.content,l);row.querySelector(".fs").replaceChildren(...l.map(p=>{const s=box.querySelector('[data-p="'+p+'"] svg').cloneNode(true);s.setAttribute("width",34);s.setAttribute("height",34);return s}));next.set(t,l);save()});`;

export const starsHtml = (teams: StarTeam[]) => page("Each team’s stars", `${nav("none")}${back("/account", "Back")}<h1>Each team’s stars</h1><p class="sub">Tap a team to change who shows on Games, and in what order.</p>${teams.length ? `<div class="sts">${teams.map((t) => { const g = { home: { id: t.id }, away: { id: t.id } } as Parameters<typeof dotOf>[0];
  return `<button type="button" class="st1" id="t${esc(t.id)}" data-sheet aria-haspopup="dialog"><span>${dotOf(g, "home")}<b>${esc(t.name)}</b><span class="fs">${t.on.map((p) => poster({ pid: p, team: t.id }, 34, true, true)).join("")}</span></span></button><template>${card(t)}</template>`; }).join("")}</div>` : `<p class="none">The lists aren’t ready yet. Try again in five minutes.</p>`}`, { css: CSS, script: JS });

async function starTeams(env: Env): Promise<StarTeam[]> {
  const [men, now, names] = await Promise.all([env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(MEN_KEY).first<{ value: string }>(), todaysStars(env), env.STATS_DB!.prepare("SELECT espn_id id, name FROM teams WHERE espn_id IS NOT NULL").all<{ id: string; name: string }>()]);
  if (!men || !now) return [];
  const all = JSON.parse(men.value) as Record<string, Listed[]>;
  return names.results.filter((t) => all[t.id]).map((t) => ({ id: String(t.id), name: teamNick(t.name), on: (now.teams[t.id] ?? []).map((m) => m.pid), men: all[t.id] })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Only `accountRoutes` calls this, for Daston and Deanna. */
export async function starsRoute(req: Request, env: Env, who: string): Promise<Response> {
  if (req.method !== "POST") return starsHtml(await starTeams(env));
  const no = (why: string) => Response.json({ error: why }, { status: 400 });
  if (!(req.headers.get("content-type") ?? "").includes("json")) return no("json only");
  const b = (await req.json().catch(() => null)) as { team?: unknown; pids?: unknown } | null, team = String(b?.team ?? ""), pids = Array.isArray(b?.pids) ? [...new Set(b.pids.map(Number))] : null;
  const row = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(MEN_KEY).first<{ value: string }>(), men = row && (JSON.parse(row.value) as Record<string, Listed[]>), roster = men && Object.hasOwn(men, team) ? men[team].map((m) => m.pid) : null;
  if (!roster || !pids || pids.length > MOST || pids.some((p) => !roster.includes(p))) return no("not a list of this team's players");
  const own: Own & { by: string; at: string } = { pids, roster, by: who, at: new Date().toISOString() };
  await (pids.length ? env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(OWN_KEY + team, JSON.stringify(own)) : env.DB.prepare("DELETE FROM kb_report WHERE key = ?").bind(OWN_KEY + team)).run();
  await saveStars(env).catch(caught("stars after his own pick")); // his list is safe by now; the cron catches up
  return Response.json({ ok: true });
}
