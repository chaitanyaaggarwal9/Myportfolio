#!/usr/bin/env node
/*
 * Static checks for the portfolio. No dependencies.
 *   node scripts/check-site.mjs
 * Exits non-zero if any check fails.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

/* Case-sensitive existence check. macOS file systems ignore case, but
 * Vercel (Linux) does not, so compare every path segment exactly. */
function existsExact(rel) {
  let dir = root;
  for (const part of rel.split("/").filter(Boolean)) {
    let names;
    try {
      names = readdirSync(dir);
    } catch (e) {
      return false;
    }
    if (!names.includes(part)) return false;
    dir = join(dir, part);
  }
  return true;
}

const html = read("index.html");
const css = read("css/main.css");
const js = read("js/main.js");
const profile = JSON.parse(read("data/profile.json"));

let failures = 0;
const pass = (msg) => console.log("  ok   " + msg);
const fail = (msg) => {
  failures++;
  console.log("  FAIL " + msg);
};
const check = (cond, msg) => (cond ? pass(msg) : fail(msg));

console.log("HTML structure");
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
check(dupes.length === 0, "no duplicate ids" + (dupes.length ? ": " + dupes.join(", ") : ""));

const anchors = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
const missing = [...new Set(anchors)].filter((a) => !ids.includes(a));
check(missing.length === 0, "every #anchor has a target" + (missing.length ? ": " + missing.join(", ") : ""));

const h1s = (html.match(/<h1[\s>]/g) || []).length;
check(h1s === 1, "exactly one <h1> (found " + h1s + ")");

const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
check(imgs.every((t) => /\salt="[^"]+"/.test(t)), "every <img> has non-empty alt");
check(imgs.every((t) => /\swidth="\d+"/.test(t) && /\sheight="\d+"/.test(t)), "every <img> has width and height (CLS)");

const blanks = [...html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)].map((m) => m[0]);
check(blanks.every((t) => /rel="[^"]*noopener/.test(t)), "every target=_blank link has rel=noopener");

const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].filter((m) => !/application\/ld\+json/.test(m[1]));
check(inlineScripts.length === 0, "no inline executable <script> (CSP without unsafe-inline)");
check(!/\sstyle="/.test(html), "no inline style attributes");
check(!/\son[a-z]+="/i.test(html), "no inline event handlers");

console.log("Local asset references");
const refs = new Set();
for (const m of html.matchAll(/(?:src|href|poster)="([^"#?:]+)(?:\?[^"]*)?"/g)) refs.add(m[1]);
for (const m of css.matchAll(/url\(["']?([^"')?:]+)["']?\)/g)) refs.add(m[1]);
refs.add("data/profile.json");
for (const g of ["namaste", "hi", "dance"]) refs.add("Public/video/avatar-" + g + ".mp4");
const broken = [...refs].filter((r) => !r.startsWith("mailto") && !r.startsWith("tel") && !existsExact(r));
check(broken.length === 0, refs.size + " local references resolve (case-sensitive)" + (broken.length ? ": " + broken.join(", ") : ""));
check(js.includes('"Public/video/avatar-"'), "avatar video base path uses the case-correct Public/ folder");

console.log("Content rules");
const visible = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
const banned = [
  /concrete foundations/i,
  /concrete to code/i,
  /pouring concrete/i,
  /civil[- ]engineering/i,
  /80% (cost|reduction)/i,
  /1,?600 (weekly )?(person-)?hours/i,
  /569[-. ]?7467/,
  /\bDAU\b[^.]{0,40}2,000|2,000[^.]{0,40}\b(DAU|MAU)\b/
];
for (const re of banned) check(!re.test(visible) && !re.test(JSON.stringify(profile)), "absent: " + re);
for (const f of ["index.html", "privacy.html", "accessibility.html", "js/main.js", "api/chat.js"]) {
  check(!/569[-. ]?7467|href="tel:/.test(read(f)), "no phone number or tel: link in " + f);
}
const emDash = "\u2014";
check(!visible.includes(emDash), "no em dashes in page text");
check(!JSON.stringify(profile).includes(emDash), "no em dashes in assistant data");
check(/Technical Product Manager at <strong>METY Foundation<\/strong>/.test(html), "hero names METY Foundation as current employer");
check(/MyEdMaster, LLC<\/span><\/h3>/.test(html) && !/MyEdMaster[^<]{0,80}Present/.test(html), "MyEdMaster is not shown as current");

console.log("Page and assistant data agree");
const facts = [
  ["75%", "75% cost reduction"],
  ["$4,000", "$4,000 before"],
  ["$1,000", "$1,000 after"],
  ["2,000", "2,000 users"],
  ["983", "Rizo Lang 983 downloads"],
  ["29 languages", "29 languages"],
  ["3.80/4.00", "GPA"],
  ["Oct 2026", "METY start"],
  ["Aug 2025", "MyEdMaster start"],
  ["Sep 2026", "MyEdMaster end"],
  ["Sep 2025", "Handshake start"],
  ["Jun 2026", "Handshake end"],
  ["Aug 2020", "Savax start"],
  ["Jul 2023", "Savax end"],
  ["May 2016", "PKA start"],
  ["Jul 2020", "PKA end"]
];
const profileText = JSON.stringify(profile).replace(/October/g, "Oct").replace(/August/g, "Aug").replace(/September/g, "Sep").replace(/June/g, "Jun").replace(/July/g, "Jul");
for (const [needle, label] of facts) {
  check(html.includes(needle) && profileText.includes(needle), label + " (" + needle + ") on page and in data/profile.json");
}
for (const cert of profile.certifications) check(html.includes(cert), "certification on page: " + cert);
check(profile.experience[0].company === "METY Foundation" && profile.experience[0].current === true, "profile: METY Foundation first and current");
check(profile.experience.filter((e) => e.current).length === 1, "profile: exactly one current role");

console.log("Privacy and accessibility pages");
const analyticsJs = read("js/analytics.js");
const themeJs = read("js/theme.js");
const chatJs = read("api/chat.js");
const sitemap = read("sitemap.xml");
for (const page of ["privacy.html", "accessibility.html"]) {
  check(existsExact(page), page + " exists");
  const p = read(page);
  check((p.match(/<h1[\s>]/g) || []).length === 1, page + ": exactly one <h1>");
  const pids = [...p.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  check(pids.length === new Set(pids).size, page + ": no duplicate ids");
  check([...p.matchAll(/href="#([^"]+)"/g)].every((m) => pids.includes(m[1])), page + ": every #anchor has a target");
  check([...p.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].length === 0, page + ": no inline <script>");
  check(!/\sstyle="/.test(p) && !/\son[a-z]+="/i.test(p), page + ": no inline styles or handlers");
  check([...p.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)].every((m) => /rel="[^"]*noopener/.test(m[0])), page + ": target=_blank links have rel=noopener");
  const prefs = [...p.matchAll(/(?:src|href)="([^"#?:]+)(?:\?[^"]*)?"/g)].map((m) => m[1]).filter((r) => r !== "./");
  const pbroken = prefs.filter((r) => !existsExact(r));
  check(pbroken.length === 0, page + ": local references resolve" + (pbroken.length ? ": " + pbroken.join(", ") : ""));
  check(!p.replace(/<[^>]+>/g, " ").includes(emDash), page + ": no em dashes");
  check(/id="cookie-settings"/.test(p) && /id="consent"/.test(p), page + ": cookie settings work here");
  check(sitemap.includes("https://chaitanyaaggarwal.com/" + page), page + " listed in sitemap.xml");
}
for (const page of ["index.html", "privacy.html", "accessibility.html"]) {
  const p = read(page);
  check(/href="privacy\.html"/.test(p) && /href="accessibility\.html"/.test(p), page + ": footer links to privacy and accessibility");
}
const privacy = read("privacy.html");
const gaId = (analyticsJs.match(/G-([A-Z0-9]+)/) || [])[1];
check(!!gaId && privacy.includes("_ga_" + gaId), "privacy names the GA cookie for the configured property (G-" + gaId + ")");
check(/"analytics-consent"/.test(analyticsJs) && privacy.includes("<code>analytics-consent</code>"), "privacy names the consent storage key used in analytics.js");
check(/getItem\("theme"\)/.test(themeJs) && privacy.includes("<code>theme</code>"), "privacy names the theme storage key used in theme.js");
check(/ad_storage: "denied"/.test(analyticsJs) && /Advertising features are turned off/.test(privacy), "privacy: ads off matches analytics.js");
const logged = [...chatJs.matchAll(/console\.\w+\(([^)]*)\)/g)].map((m) => m[1]);
check(logged.every((a) => !/messages|question|content|body|ip\b/i.test(a)), "privacy: chat server logs no visitor text or IP (" + logged.length + " log calls)");
check(/function sweep\(/.test(chatJs) && /hits\.delete\(ip\)/.test(chatJs), "privacy: chat rate limiter deletes old IP entries");

console.log(failures ? "\n" + failures + " check(s) failed" : "\nAll checks passed");
process.exit(failures ? 1 : 0);
