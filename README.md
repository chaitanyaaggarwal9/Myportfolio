# chaitanyaaggarwal.com

Portfolio of Chaitanya Aggarwal, Technical Product Manager (AI products, cloud platforms, SaaS, developer tools).

Static HTML, CSS, and JavaScript with no framework and no build step, plus one serverless function for the AI assistant. Hosted on Vercel; pushing to `main` deploys production.

## Structure

```text
index.html                 The whole page: hero, work, case study, experience, skills, about, contact, assistant
privacy.html               Privacy policy (Google Analytics, assistant, contact, choices)
accessibility.html         Accessibility statement (WCAG 2.2 AA goal, testing, known limits)
css/main.css               Design system (dark-first tokens + light theme), layout, responsive rules
js/theme.js                Runs in <head> before paint: applies saved theme (dark by default)
js/analytics.js            Google Analytics 4 config (G-TGH0EWDTE4), kept out of inline script for CSP
js/main.js                 Theme toggle, mobile menu, scroll reveal, avatar, portfolio assistant
data/profile.json          Single source of truth for the assistant: facts, projects, FAQ answers
api/chat.js                Vercel function: POST /api/chat, answers via OpenRouter from data/profile.json
vercel.json                Security headers (CSP, frame, MIME, referrer, permissions) and cache rules
robots.txt, sitemap.xml    Crawling
assets/                    Resume PDF, photo, favicon, Open Graph image
Public/images/             Product screenshots and the avatar poster
Public/video/              Avatar clips (MP4 used everywhere; WebM kept but unused)
scripts/check-site.mjs     Static checks (runs in CI)
scripts/test-api.cjs       API unit tests with OpenRouter mocked (runs in CI)
scripts/e2e.cjs            Browser tests with Playwright (run locally)
.github/workflows/         Malware scan and site checks, both read-only
```

Paths are case-sensitive on Vercel. The image and video folder is `Public/` with a capital P.

## Editing content

Text on the page lives in `index.html`. The assistant answers from `data/profile.json`. When a fact changes (a date, a metric, a role), update **both**, then run `node scripts/check-site.mjs`: it fails if the page and the assistant data disagree on key facts, if a removed phrase comes back, or if an asset path is wrong.

`privacy.html` describes what the code does. If you add a tracker, a cookie, a new analytics event type, a third-party service, or change what `api/chat.js` stores or logs, update the privacy policy and its "Last updated" date in the same change. `check-site.mjs` verifies the GA cookie name, storage keys, ad settings and chat logging against the code.

When you change CSS or JS, bump the `?v=` value on their tags in `index.html` so returning visitors get the new file.

## Portfolio assistant

- With `OPENROUTER_API_KEY` set in Vercel, questions go to `/api/chat`, which calls OpenRouter with a system prompt built from `data/profile.json`. The key never reaches the browser. The panel shows "AI answers, grounded in my resume".
- Without a key, or if OpenRouter fails, the page falls back to the prepared FAQ answers in `data/profile.json` and labels itself "Portfolio FAQ: prepared answers".

Vercel environment variables (Project > Settings > Environment Variables):

| Name | Required | Default |
|---|---|---|
| `OPENROUTER_API_KEY` | yes, to enable AI answers | none |
| `OPENROUTER_MODEL` | no | `anthropic/claude-haiku-5.5` |
| `ALLOWED_ORIGINS` | no | `https://chaitanyaaggarwal.com`, `https://www.chaitanyaaggarwal.com`, plus the deployment's own Vercel URL |

Abuse and cost controls: the endpoint only accepts JSON `POST` requests from the site's own origin, caps each question at 600 characters, sends at most 8 messages of history, limits replies to 450 tokens, and rate-limits per IP (8 per minute, 60 per day, per server instance). Set a **credit limit on the OpenRouter key** as the hard spending ceiling, because serverless instances do not share rate-limit memory.

## Local preview

```bash
python3 -m http.server 8765 --bind 127.0.0.1
# open http://127.0.0.1:8765
```

The plain server has no `/api`, so the assistant runs in FAQ mode locally. To exercise the function locally, use `vercel dev` with the environment variables above.

## Tests

```bash
node scripts/check-site.mjs          # static checks
node scripts/test-api.cjs            # API unit tests, no network
PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node scripts/e2e.cjs   # browser tests (server must be running)
BROWSER=webkit PLAYWRIGHT_CORE=... node scripts/e2e.cjs                       # Safari engine, if installed
```

`e2e.cjs` mocks `/api/chat`, applies the headers from `vercel.json` so the Content Security Policy is enforced, and checks 8 viewport widths (320 to 1920px), the mobile menu, theme toggle, assistant (FAQ, AI, rate-limit and XSS cases), avatar playback and failure handling, and lab LCP/CLS.

## Deploy

1. Work on a branch; open a pull request. The malware scan and site checks run on every push.
2. Vercel builds a preview URL for the branch. Check it.
3. Merge to `main` to deploy production.
4. Verify production: `curl -s https://chaitanyaaggarwal.com/ | grep 'name="release"'` shows the release in `<meta name="release">`.
