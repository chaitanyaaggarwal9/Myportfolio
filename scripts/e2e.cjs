#!/usr/bin/env node
/*
 * Browser end-to-end checks (Playwright, Chromium by default).
 *
 *   python3 -m http.server 8765 --bind 127.0.0.1    # in another terminal
 *   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node scripts/e2e.cjs
 *
 * Env: BASE_URL (default http://127.0.0.1:8765/), BROWSER (chromium|webkit|firefox),
 *      SHOTS (folder for screenshots, optional).
 * The local server has no /api, so /api/chat is mocked per test. The security
 * headers from vercel.json are injected on the document so CSP is enforced.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const pw = require(process.env.PLAYWRIGHT_CORE || "playwright-core");

const BASE = process.env.BASE_URL || "http://127.0.0.1:8765/";
const BROWSER = process.env.BROWSER || "chromium";
const SHOTS = process.env.SHOTS || "";
const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "vercel.json"), "utf8"));
const SEC_HEADERS = {};
for (const h of vercel.headers[0].headers) SEC_HEADERS[h.key] = h.value;
/* upgrade-insecure-requests would rewrite http://127.0.0.1 requests; drop it locally only. */
SEC_HEADERS["Content-Security-Policy"] = SEC_HEADERS["Content-Security-Policy"].replace("; upgrade-insecure-requests", "");

let failures = 0;
const results = [];
function record(ok, name, detail) {
  results.push({ ok, name });
  if (!ok) failures++;
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "  (" + detail + ")" : ""));
}

async function newPage(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 1440, height: 900 },
    reducedMotion: opts.reducedMotion || "no-preference",
    isMobile: !!opts.isMobile,
    hasTouch: !!opts.isMobile
  });
  const page = await ctx.newPage();
  const errors = [];
  const csp = [];
  const media = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    const t = m.text();
    if (/Content Security Policy/i.test(t)) csp.push(t);
    else if (m.type() === "error" && !/googletagmanager|google-analytics|net::ERR_/i.test(t)) errors.push(t);
  });
  page.on("request", (r) => {
    if (/\.mp4/.test(r.url())) media.push(r.url().split("/").pop());
  });
  await page.route(/\/([a-z-]+\.html)?(\?.*)?$/, async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const resp = await route.fetch();
    route.fulfill({ response: resp, headers: Object.assign({}, resp.headers(), SEC_HEADERS) });
  });
  /* Never send analytics from tests: every test context would count as a
   * new visitor in GA4 (this inflated real reports on 2026-12-07). The tag
   * still loads, so CSP is still exercised; only the hit is dropped. */
  await page.route(/google-analytics\.com|analytics\.google\.com|doubleclick\.net|www\.google\.com\/g\/collect/, (r) => r.abort());
  if (opts.api) await page.route("**/api/chat", opts.api);
  else await page.route("**/api/chat", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"reply":null,"fallback":"ai_unavailable"}' }));
  if (opts.blockVideo) await page.route(/\.mp4/, (r) => r.abort());
  return { ctx, page, errors, csp, media };
}

async function main() {
  const browser = await pw[BROWSER].launch();
  console.log("Browser: " + BROWSER + " " + browser.version() + "  Base: " + BASE + "\n");

  /* ---------- 1. Load, content, SEO ---------- */
  {
    const { ctx, page, errors, csp } = await newPage(browser);
    const resp = await page.goto(BASE, { waitUntil: "networkidle" });
    record(resp.status() === 200, "page returns 200");
    record((await page.title()) === "Chaitanya Aggarwal | Technical Product Manager – AI & Cloud Platforms", "SEO title");
    const desc = await page.getAttribute('meta[name="description"]', "content");
    record(/^Technical Product Manager specializing in AI products/.test(desc || ""), "meta description");
    record((await page.getAttribute('link[rel="canonical"]', "href")) === "https://chaitanyaaggarwal.com/", "canonical URL");
    record(/og-image\.png$/.test(await page.getAttribute('meta[property="og:image"]', "content")), "og:image set");
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    record(ld["@graph"][0]["@type"] === "Person" && ld["@graph"][0].worksFor.name === "METY Foundation", "Person JSON-LD with METY Foundation");
    const h1 = await page.locator("h1").innerText();
    record(/I build intelligent products\.\s*I scale what matters\./.test(h1), "hero headline");
    record(await page.getByText("Technical Product Manager at METY Foundation").isVisible(), "current role visible in hero");
    const body = await page.locator("body").innerText();
    record(!/concrete foundations|concrete to code/i.test(body), "no construction-themed branding");
    record(/MyEdMaster, LLC/.test(body) && !/MyEdMaster[^\n]*Present/.test(body), "MyEdMaster shown as previous");
    record(errors.length === 0, "no console or page errors", errors.join(" | "));
    record(csp.length === 0, "no CSP violations with production headers", csp.join(" | "));
    const ogResp = await page.request.get(BASE + "assets/og-image.png");
    record(ogResp.ok(), "og-image.png served");
    const pdf = await page.request.get(BASE + "assets/Chaitanya_Aggarwal_Resume.pdf");
    record(pdf.ok() && /pdf/.test(pdf.headers()["content-type"] || ""), "resume PDF downloads");
    for (const f of ["robots.txt", "sitemap.xml", "assets/favicon.svg", "data/profile.json"]) {
      const r = await page.request.get(BASE + f);
      record(r.ok(), f + " served");
    }
    /* first Tab reaches the skip link */
    /* Safari (WebKit) on macOS moves Tab between links only with Option+Tab. */
    await page.keyboard.press(BROWSER === "webkit" ? "Alt+Tab" : "Tab");
    record((await page.evaluate(() => document.activeElement.className)) === "skip-link", "first Tab focuses skip link");
    /* anchor navigation */
    await page.click('.nav-desktop a[href="#case-study"]');
    let top = 9999;
    for (let i = 0; i < 30 && Math.abs(top - 80) > 40; i++) {
      await page.waitForTimeout(150);
      top = await page.locator("#case-study").evaluate((el) => el.getBoundingClientRect().top);
    }
    record(top >= 0 && top < 200, "nav link scrolls to case study", "top=" + Math.round(top));
    await ctx.close();
  }

  /* ---------- 2. Responsive widths ---------- */
  for (const w of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    const { ctx, page } = await newPage(browser, { viewport: { width: w, height: w < 768 ? 800 : 900 }, reducedMotion: "reduce" });
    await page.goto(BASE, { waitUntil: "networkidle" });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const wide = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll("main *").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width && r.right > window.innerWidth + 1 && !el.closest("pre")) out.push(el.tagName + "." + el.className);
      });
      return out.slice(0, 3);
    });
    record(over <= 0 && wide.length === 0, "no horizontal overflow at " + w + "px", wide.join(", "));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, BROWSER + "-" + w + ".png") });
    await ctx.close();
  }

  /* ---------- 3. Mobile menu and theme ---------- */
  {
    const { ctx, page } = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true });
    await page.goto(BASE, { waitUntil: "networkidle" });
    const btn = page.locator("#menu-button");
    record(await btn.isVisible(), "menu button visible on mobile");
    await btn.click();
    record((await btn.getAttribute("aria-expanded")) === "true" && (await page.locator("#mobile-nav").isVisible()), "menu opens");
    await page.keyboard.press("Escape");
    record((await btn.getAttribute("aria-expanded")) === "false" && (await page.evaluate(() => document.activeElement.id)) === "menu-button", "Escape closes menu and returns focus");
    await btn.click();
    await page.locator('#mobile-nav a[href="#experience"]').click();
    record(await page.locator("#mobile-nav").isHidden(), "menu closes after choosing a link");
    const box = await btn.boundingBox();
    record(box.width >= 40 && box.height >= 40, "menu button touch target >= 40px");

    await page.click("#theme-toggle");
    record((await page.getAttribute("html", "data-theme")) === "light", "theme toggles to light");
    await page.reload({ waitUntil: "networkidle" });
    record((await page.getAttribute("html", "data-theme")) === "light", "theme choice persists after reload");
    await ctx.close();
  }

  /* ---------- 4. Assistant: FAQ fallback ---------- */
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const { ctx, page, errors } = await newPage(browser, { viewport: vp, reducedMotion: "reduce" });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.focus("#assistant-launcher");
    await page.keyboard.press("Enter");
    const panel = page.locator("#assistant-panel");
    record(await panel.isVisible(), vp.width + "px: assistant opens with keyboard");
    record((await page.evaluate(() => document.activeElement.id)) === "assistant-input", vp.width + "px: focus moves to input");
    const pb = await panel.boundingBox();
    record(pb.y >= 0 && pb.y + pb.height <= vp.height && pb.x >= 0 && pb.x + pb.width <= vp.width, vp.width + "px: panel fits in viewport", JSON.stringify(pb));
    await page.waitForSelector("#assistant-suggestions button");
    record((await page.locator("#assistant-suggestions button").count()) >= 10, vp.width + "px: suggestions loaded from data/profile.json");
    await page.fill("#assistant-input", "How did you cut cloud costs?");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelectorAll(".msg-bot:not(.msg-typing)").length >= 2);
    const ans = await page.locator(".msg-bot:not(.msg-typing)").last().innerText();
    record(/\$4,000 to \$1,000/.test(ans), vp.width + "px: FAQ answers the cost question");
    record(/Portfolio FAQ/.test(await page.locator("#assistant-mode").innerText()), vp.width + "px: mode honestly labelled as FAQ");
    for (let i = 0; i < 5; i++) {
      await page.locator("#assistant-suggestions button").nth(i).click();
      await page.waitForFunction((n) => document.querySelectorAll(".msg-bot:not(.msg-typing)").length >= n, 3 + i);
    }
    const scroll = await page.locator("#assistant-log").evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, st: el.scrollTop }));
    record(scroll.sh > scroll.ch && scroll.st + scroll.ch >= scroll.sh - 2, vp.width + "px: log scrolls and stays pinned to newest", JSON.stringify(scroll));
    const pb2 = await panel.boundingBox();
    record(pb2.y + pb2.height <= vp.height, vp.width + "px: panel does not grow off-screen");
    await page.fill("#assistant-input", "what is your favourite pizza");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    record(/don't have a prepared answer/.test(await page.locator(".msg-bot:not(.msg-typing)").last().innerText()), vp.width + "px: unknown question gets an honest fallback");
    await page.keyboard.press("Escape");
    record((await panel.isHidden()) && (await page.evaluate(() => document.activeElement.id)) === "assistant-launcher", vp.width + "px: Escape closes and returns focus");
    record(errors.length === 0, vp.width + "px: no errors during assistant use", errors.join(" | "));
    if (SHOTS && vp.width === 390) {
      await page.click("#assistant-launcher");
      await page.screenshot({ path: path.join(SHOTS, BROWSER + "-assistant-390.png") });
    }
    await ctx.close();
  }

  /* ---------- 5. Assistant: AI mode, XSS, rate limit ---------- */
  {
    let lastBody = null;
    const { ctx, page } = await newPage(browser, {
      api: (route) => {
        lastBody = JSON.parse(route.request().postData());
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reply: '<img src=x onerror="window.__xss=1"> I lead a 20-person team.' }) });
      }
    });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.click("#assistant-launcher");
    await page.fill("#assistant-input", "Tell me about your team");
    await page.click(".assistant-send");
    await page.waitForFunction(() => document.querySelectorAll(".msg-bot:not(.msg-typing)").length >= 2);
    record(/AI answers/.test(await page.locator("#assistant-mode").innerText()), "AI mode labelled when /api/chat answers");
    record((await page.locator("#assistant-log img").count()) === 0 && !(await page.evaluate(() => window.__xss)), "AI reply rendered as text (no HTML injection)");
    record(Array.isArray(lastBody.messages) && lastBody.messages[0].content === "Tell me about your team", "client sends the question to /api/chat");
    await page.fill("#assistant-input", "And your stack?");
    await page.click(".assistant-send");
    await page.waitForFunction(() => document.querySelectorAll(".msg-bot:not(.msg-typing)").length >= 3);
    record(lastBody.messages.length === 3 && lastBody.messages[1].role === "assistant", "conversation history sent for follow-ups");
    await ctx.close();
  }
  {
    const { ctx, page } = await newPage(browser, { api: (r) => r.fulfill({ status: 429, contentType: "application/json", body: '{"error":"rate_limited"}' }) });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.click("#assistant-launcher");
    await page.fill("#assistant-input", "What is Rizo?");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelectorAll(".msg-bot:not(.msg-typing)").length >= 2);
    const t = await page.locator(".msg-bot:not(.msg-typing)").last().innerText();
    record(/VS Code/.test(t) && /Too many questions/.test(t), "429 falls back to a prepared answer with a note");
    await ctx.close();
  }

  /* ---------- 6. Avatar ---------- */
  {
    const { ctx, page, media, errors } = await newPage(browser);
    await page.goto(BASE, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    record(media.includes("avatar-namaste.mp4"), "desktop: greeting video loads after page load");
    await page.click('[data-gesture="dance"]');
    await page.waitForFunction(() => /dance\.mp4/.test(document.getElementById("avatar-video").currentSrc), null, { timeout: 4000 });
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => {
      const v = document.getElementById("avatar-video");
      return { playing: !v.paused, cls: v.classList.contains("is-playing"), pressed: document.querySelector('[data-gesture="dance"]').getAttribute("aria-pressed") };
    });
    record(st.playing && st.cls && st.pressed === "true", "Dance button plays dance.mp4 and sets aria-pressed", JSON.stringify(st));
    const posterOk = await page.evaluate(() => {
      const i = document.querySelector(".avatar-poster");
      return i.complete && i.naturalWidth > 0;
    });
    record(posterOk, "static poster image loads");
    record(errors.length === 0, "no errors during avatar playback", errors.join(" | "));
    await ctx.close();
  }
  {
    const { ctx, page, media } = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true });
    await page.goto(BASE, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    record(media.length === 0, "mobile: no video downloaded on load", media.join(","));
    await page.locator('[data-gesture="hi"]').tap();
    await page.waitForTimeout(800);
    record(media.includes("avatar-hi.mp4"), "mobile: tapping Wave loads only that video");
    await ctx.close();
  }
  {
    const { ctx, page, media } = await newPage(browser, { reducedMotion: "reduce" });
    await page.goto(BASE, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    record(media.length === 0, "reduced motion: no autoplay");
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await newPage(browser, { blockVideo: true });
    await page.goto(BASE, { waitUntil: "load" });
    await page.waitForTimeout(800);
    await page.click('[data-gesture="dance"]');
    await page.waitForTimeout(1200);
    const st = await page.evaluate(() => ({
      cls: document.getElementById("avatar-video").classList.contains("is-playing"),
      poster: getComputedStyle(document.querySelector(".avatar-poster")).display !== "none"
    }));
    record(!st.cls && st.poster && errors.length === 0, "failed video keeps the poster and breaks nothing", JSON.stringify(st) + errors.join("|"));
    await ctx.close();
  }

  /* ---------- 7a. Analytics events and consent (read from dataLayer; hits are blocked) ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "America/New_York", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.route(/google-analytics\.com|analytics\.google\.com|doubleclick\.net|www\.google\.com\/g\/collect/, (r) => r.abort());
    await page.route("**/api/chat", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"reply":null,"fallback":"ai_unavailable"}' }));
    await page.goto(BASE, { waitUntil: "networkidle" });
    const events = () => page.evaluate(() => window.dataLayer.filter((d) => d[0] === "event").map((d) => [d[1], d[2] || {}]));
    const consents = await page.evaluate(() => window.dataLayer.filter((d) => d[0] === "consent").map((d) => [d[1], d[2]]));
    record(consents[0][0] === "default" && consents[0][1].analytics_storage === "denied" && consents[0][1].region.includes("DE") && consents[0][1].region.includes("GB"), "consent default: analytics denied for EEA/UK region");
    record(consents[1][1].analytics_storage === "granted" && consents[1][1].ad_storage === "denied", "consent default elsewhere: analytics granted, ads denied");
    const order = await page.evaluate(() => window.dataLayer.findIndex((d) => d[0] === "consent") < window.dataLayer.findIndex((d) => d[0] === "config"));
    record(order, "consent defaults queued before config");
    record(await page.locator("#consent").isHidden(), "US timezone: no cookie banner");

    /* stop navigation/downloads but let the page's own listener see the click */
    await page.evaluate(() => document.addEventListener("click", (e) => { if (e.target.closest("a")) e.preventDefault(); }, true));
    await page.click('.hero-actions a[download]');
    await page.click('.hero-actions a[href="#work"]');
    await page.click('.contact-actions a[href^="mailto:"]');
    await page.click('.contact-actions a[href*="calendly"]');
    await page.click('#p3-title >> xpath=ancestor::article//a[contains(@href,"marketplace")]');
    await page.click('.nav-desktop a[href="#skills"]');
    await page.click('[data-gesture="dance"]');
    await page.click("#theme-toggle");
    await page.click("#assistant-launcher");
    await page.waitForSelector("#assistant-suggestions button");
    await page.locator("#assistant-suggestions button").first().click();
    await page.waitForFunction(() => document.querySelectorAll(".msg-bot:not(.msg-typing)").length >= 2);
    await page.fill("#assistant-input", "my email is someone@example.com, what is rizo");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelectorAll(".msg-bot:not(.msg-typing)").length >= 3);
    await page.keyboard.press("Escape");
    for (let y = 0; y < 12000; y += 600) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(300);
    const ev = await events();
    const has = (name, pred) => ev.some(([n, p]) => n === name && (!pred || pred(p)));
    record(has("resume_download", (p) => p.link_location === "top"), "event: resume_download with location");
    record(has("cta_click", (p) => p.target === "work"), "event: cta_click Explore My Work");
    record(has("contact_click", (p) => p.method === "email"), "event: contact_click email");
    record(has("contact_click", (p) => p.method === "calendly"), "event: contact_click calendly");
    record(has("project_link_click", (p) => p.project === "Rizo" && /Marketplace/.test(p.link_text)), "event: project_link_click Rizo Marketplace");
    record(has("nav_click", (p) => p.section === "skills"), "event: nav_click skills");
    record(has("avatar_play", (p) => p.gesture === "dance" && p.trigger === "button"), "event: avatar_play dance");
    record(has("theme_change", (p) => p.theme === "light"), "event: theme_change");
    record(has("assistant_open"), "event: assistant_open");
    record(has("assistant_question", (p) => p.source === "suggestion" && p.mode === "faq" && p.topic === "role"), "event: assistant_question from suggestion with topic");
    record(has("assistant_question", (p) => p.source === "typed" && /^[a-z]+$/.test(p.topic)), "event: assistant_question typed, topic is an id not text");
    record(!JSON.stringify(ev).includes("example.com") && !JSON.stringify(ev).includes("my email"), "no typed text or email sent to analytics");
    const sections = ev.filter(([n]) => n === "section_view").map(([, p]) => p.section);
    record(["work", "case-study", "experience", "skills", "about", "contact"].every((s) => sections.includes(s)), "event: section_view for every section, including tall ones", sections.join(","));
    record(new Set(sections).size === sections.length, "section_view fires once per section");
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/Berlin", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.route(/google-analytics\.com|analytics\.google\.com|doubleclick\.net|www\.google\.com\/g\/collect/, (r) => r.abort());
    await page.goto(BASE, { waitUntil: "networkidle" });
    const banner = page.locator("#consent");
    record(await banner.isVisible(), "Europe timezone: cookie banner shown");
    const bb = await banner.boundingBox();
    record(bb.x >= 0 && bb.x + bb.width <= 390 && bb.y + bb.height <= 844, "banner fits a 390px screen");
    await page.click('[data-consent="granted"]');
    record(await banner.isHidden(), "Accept hides banner");
    const upd = await page.evaluate(() => window.dataLayer.filter((d) => d[0] === "consent" && d[1] === "update").map((d) => d[2].analytics_storage));
    record(upd[upd.length - 1] === "granted" && (await page.evaluate(() => localStorage.getItem("analytics-consent"))) === "granted", "Accept sends consent update and remembers it");
    await page.reload({ waitUntil: "networkidle" });
    record(await banner.isHidden(), "choice remembered: no banner after reload");
    const upd2 = await page.evaluate(() => window.dataLayer.filter((d) => d[0] === "consent" && d[1] === "update").map((d) => d[2].analytics_storage));
    record(upd2[0] === "granted", "saved choice re-applied before config on next visit");
    await page.click("#cookie-settings");
    record(await banner.isVisible(), "footer Cookie settings reopens banner");
    await page.click('[data-consent="denied"]');
    record((await page.evaluate(() => localStorage.getItem("analytics-consent"))) === "denied", "Decline stores denied");
    await ctx.close();
  }

  /* ---------- 8. Privacy and accessibility pages ---------- */
  console.log("\n8. Privacy and accessibility pages");
  const AXE = process.env.AXE || "";
  for (const file of ["privacy.html", "accessibility.html"]) {
    for (const vp of [{ name: "320", viewport: { width: 320, height: 700 }, isMobile: true }, { name: "1440", viewport: { width: 1440, height: 900 } }]) {
      const { ctx, page, errors, csp } = await newPage(browser, { viewport: vp.viewport, isMobile: vp.isMobile, reducedMotion: "reduce" });
      const label = file + " @" + vp.name;
      const resp = await page.goto(BASE + file, { waitUntil: "load" });
      record(resp && resp.status() === 200, label + ": loads (200)");
      const info = await page.evaluate(() => ({
        h1: document.querySelector("h1") && document.querySelector("h1").textContent.trim(),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        current: (document.querySelector('.site-footer [aria-current="page"]') || {}).getAttribute
          ? document.querySelector('.site-footer [aria-current="page"]').getAttribute("href")
          : null,
        brandHref: document.querySelector(".brand").getAttribute("href")
      }));
      record(!!info.h1, label + ": has heading", info.h1);
      record(info.overflow <= 0, label + ": no horizontal overflow", info.overflow + "px");
      record(info.current === file, label + ": footer marks this page current");
      record(info.brandHref === "./", label + ": brand links home");

      /* theme toggle */
      const before = await page.getAttribute("html", "data-theme");
      await page.click("#theme-toggle");
      const after = await page.getAttribute("html", "data-theme");
      record(before !== after, label + ": theme toggle works", before + " -> " + after);

      /* cookie settings reopen the banner; Decline saves the choice and returns focus */
      await page.click("#cookie-settings");
      const shown = await page.isVisible("#consent");
      const focused = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-consent"));
      record(shown && focused === "granted", label + ": Cookie settings opens banner with focus on Accept");
      await page.click('#consent [data-consent="denied"]');
      const st = await page.evaluate(() => ({ hidden: document.getElementById("consent").hidden, saved: localStorage.getItem("analytics-consent"), focus: document.activeElement && document.activeElement.id }));
      record(st.hidden && st.saved === "denied" && st.focus === "cookie-settings", label + ": Decline saves choice and returns focus", JSON.stringify(st));

      /* checked before axe: axe's own stylesheet fetch is (correctly) blocked by connect-src */
      record(errors.length === 0, label + ": no console errors", errors.join(" | "));
      record(csp.length === 0, label + ": no CSP violations", csp.join(" | "));
      if (AXE) {
        await page.evaluate(fs.readFileSync(AXE, "utf8")); /* runs outside the CSP, like DevTools */
        for (const theme of ["dark", "light"]) {
          await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
          const v = await page.evaluate(async () => {
            const r = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] });
            return r.violations.map((x) => x.id + "(" + x.nodes.length + ")");
          });
          record(v.length === 0, label + ": axe 0 violations, " + theme + " theme", v.join(", "));
        }
      }
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, file.replace(".html", "") + "-" + vp.name + ".png"), fullPage: true });
      await ctx.close();
    }
  }

  /* ---------- 7. Core Web Vitals (lab, local server) ---------- */
  for (const vp of [{ width: 1440, height: 900, name: "desktop" }, { width: 390, height: 844, name: "mobile" }]) {
    const { ctx, page } = await newPage(browser, { viewport: vp });
    await page.addInitScript(() => {
      window.__cls = 0;
      window.__lcp = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__lcp = e.startTime))).observe({ type: "largest-contentful-paint", buffered: true });
    });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.mouse.wheel(0, 2500);
    await page.waitForTimeout(1200);
    const m = await page.evaluate(() => ({ cls: window.__cls, lcp: window.__lcp }));
    console.log("  info " + vp.name + " lab metrics (local server): LCP " + Math.round(m.lcp) + " ms, CLS " + m.cls.toFixed(4));
    record(m.cls <= 0.1, vp.name + ": CLS <= 0.1", m.cls.toFixed(4));
    record(m.lcp <= 2500, vp.name + ": LCP <= 2.5 s (local)", Math.round(m.lcp) + " ms");
    await ctx.close();
  }

  await browser.close();
  console.log(failures ? "\n" + failures + " of " + results.length + " checks failed" : "\nAll " + results.length + " browser checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
