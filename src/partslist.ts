/** How polished each part of the site is, for Daston only. Drawn from docs/parts.json, the record every change must keep up to date (docs/polish.md), so this page can't fall behind it. */
import rec from "../docs/parts.json";
import { esc, nav, page } from "./ui";

interface Part { name: string; state: string; checked?: string; proof?: string; misses?: string[]; estimates?: { what: string; since: string }[]; next: string; daston?: { day: string; words: string; about?: string; done?: boolean }[] }
const GROUPS: [string, string, string][] = [
  ["below", "Below the minimum", "Fix these first."],
  ["not checked", "Not looked at yet", "Live, but nobody has judged them."],
  ["meets", "Meets the minimum", "Good enough to be live. Each can still get better."],
  ["strong", "Strong", "Re-checked by someone who didn't build it."],
  ["not built", "You said yes, not built yet", ""],
];
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const row = (p: Part) => {
  const done = (p.daston ?? []).filter((d) => d.done).pop(), miss = p.misses?.map((m) => m.replace(/^\w\d+: /, "")).join("; "), said = (p.daston ?? []).filter((d) => !/^Yes \(card\)$/.test(d.words));
  return `<details><summary><b>${esc(p.name)}</b>${done ? `<i>You: “${esc(done.words)}”, ${day(done.day)}</i>` : ""}<span>${esc(miss ? miss[0].toUpperCase() + miss.slice(1) : p.next)}</span></summary>
${miss ? `<p><u>Next</u>${esc(p.next)}</p>` : ""}${p.proof ? `<p><u>Looked at, ${day(p.checked!)}</u>${esc(p.proof)}</p>` : ""}${(p.estimates ?? []).map((e) => `<p><u>Still an estimate, since ${day(e.since)}</u>${esc(e.what)}</p>`).join("")}${said.map((d) => `<p><u>You said, ${day(d.day)}${d.about ? `, about ${esc(d.about)}` : ""}</u>“${esc(d.words)}”</p>`).join("")}</details>`;
};
export function partsPage(parts: Part[] = rec.parts as Part[]): Response {
  const of = (s: string) => parts.filter((p) => p.state === s);
  return page("How polished is each part", `${nav("none")}<p class="sub"><a href="/admin">← Admin</a></p><h1>How polished is each part</h1>
<p class="sub">${GROUPS.filter(([s]) => of(s).length).map(([s, name]) => `${of(s).length} ${name.toLowerCase()}`).join(" · ").replace("you said yes, not built yet", "waiting to be built")}</p>
${GROUPS.map(([s, name, sub]) => (of(s).length ? `<h2>${name} · ${of(s).length}</h2>${sub ? `<p class="sub" style="margin:0 0 8px">${sub}</p>` : ""}<div class="pl">${of(s).map(row).join("")}</div>` : "")).join("")}`, { css: CSS });
}
const CSS = `.pl{background:var(--card);border:1px solid var(--line);border-top:3px solid var(--acc)}.pl details+details{border-top:1px solid var(--line)}.pl summary{cursor:pointer;padding:12px 34px 12px 14px;list-style:none;position:relative}.pl summary::-webkit-details-marker{display:none}
.pl summary::after{content:"+";position:absolute;right:14px;top:12px;color:var(--mut)}.pl details[open] summary::after{content:"–"}.pl b{display:block;font-size:16px;line-height:1.3}.pl summary span,.pl summary i{display:block;font-size:14px;line-height:1.4;color:var(--mut);margin-top:3px;font-style:normal}.pl summary i{color:var(--fg)}
.pl p{margin:0;padding:0 14px 12px;font-size:14.5px;line-height:1.45}.pl u{display:block;text-decoration:none;font-size:12px;font-weight:700;color:var(--mut)}`;
