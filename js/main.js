/*
 * Portfolio behaviour: theme, navigation, reveal, avatar, assistant.
 * Plain ES2017, no dependencies. All dynamic text uses textContent.
 */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function $(id) {
    return doc.getElementById(id);
  }

  /* Analytics helper: no-op if analytics.js did not load. Never pass
   * personal data or text typed by the visitor. */
  function track(name, params) {
    if (typeof window.track === "function") window.track(name, params || {});
  }

  /* ---------------- Footer year ---------------- */
  var yearEl = $("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------------- Theme ---------------- */
  var themeToggle = $("theme-toggle");
  var themeMeta = doc.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    if (themeToggle) {
      themeToggle.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    }
    if (themeMeta) themeMeta.setAttribute("content", theme === "dark" ? "#09090b" : "#fafafa");
  }

  applyTheme(root.getAttribute("data-theme") === "light" ? "light" : "dark");

  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      track("theme_change", { theme: next });
      try {
        window.localStorage.setItem("theme", next);
      } catch (e) {
        /* storage blocked: theme still applies for this visit */
      }
    });
  }

  /* ---------------- Mobile navigation ---------------- */
  var menuButton = $("menu-button");
  var mobileNav = $("mobile-nav");

  function setMenu(open, returnFocus) {
    if (!menuButton || !mobileNav) return;
    mobileNav.hidden = !open;
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (!open && returnFocus) menuButton.focus();
  }

  if (menuButton && mobileNav) {
    menuButton.addEventListener("click", function () {
      setMenu(mobileNav.hidden, false);
    });
    mobileNav.addEventListener("click", function (e) {
      if (e.target instanceof Element && e.target.closest("a")) setMenu(false, false);
    });
    doc.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !mobileNav.hidden) setMenu(false, true);
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 1024 && !mobileNav.hidden) setMenu(false, false);
    });
  }

  /* ---------------- Reveal on scroll ---------------- */
  var revealEls = doc.querySelectorAll(".reveal");
  if (!reduceMotion.matches && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );
    revealEls.forEach(function (el) {
      io.observe(el);
    });
  } else {
    revealEls.forEach(function (el) {
      el.classList.add("is-visible");
    });
  }

  /* ---------------- Avatar ----------------
   * Poster image is always shown. Video is loaded only when needed:
   * - desktop, no reduced motion, no Save-Data: one greeting after load,
   *   and a wave when the pointer first enters the card (with cooldown);
   * - everyone (including mobile): when a gesture button is pressed.
   * MP4 (H.264) is used everywhere: it plays in Safari, Chrome, Firefox and
   * Edge, and its baked background matches the card colour exactly.
   */
  var stage = $("avatar-stage");
  var video = $("avatar-video");
  var gestureButtons = doc.querySelectorAll("[data-gesture]");

  if (stage && video) {
    var BASE = "Public/video/avatar-";
    var GESTURES = { namaste: "namaste", hi: "hi", dance: "dance" };
    var playing = null;
    var lastWave = 0;
    var token = 0;

    var conn = navigator.connection || {};
    var saveData = !!conn.saveData;
    var smallScreen = window.matchMedia("(max-width: 860px)").matches;
    var autoAllowed = !reduceMotion.matches && !saveData && !smallScreen;

    function setPressed(name) {
      gestureButtons.forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-gesture") === name));
      });
    }

    function stop() {
      token++;
      playing = null;
      video.classList.remove("is-playing");
      video.pause();
      setPressed(null);
    }

    function play(name, trigger) {
      if (!GESTURES[name]) return;
      if (trigger && trigger !== "auto") track("avatar_play", { gesture: name, trigger: trigger });
      var mine = ++token;
      playing = name;
      setPressed(name);
      video.onended = function () {
        if (mine === token) stop();
      };
      video.onerror = function () {
        if (mine === token) stop();
      };
      video.src = BASE + GESTURES[name] + ".mp4";
      var p = video.play();
      if (p && typeof p.then === "function") {
        p.then(function () {
          if (mine === token) video.classList.add("is-playing");
        }).catch(function () {
          /* autoplay blocked or decode failure: keep the poster */
          if (mine === token) stop();
        });
      } else {
        video.classList.add("is-playing");
      }
    }

    gestureButtons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", function () {
        var name = btn.getAttribute("data-gesture");
        if (playing === name) stop();
        else play(name, "button");
      });
    });

    if (autoAllowed) {
      window.addEventListener("load", function () {
        window.setTimeout(function () {
          if (!playing && !doc.hidden) play("namaste", "auto");
        }, 600);
      });

      if (window.matchMedia("(pointer: fine)").matches) {
        stage.addEventListener("pointerenter", function () {
          var now = Date.now();
          if (playing || now - lastWave < 8000) return;
          lastWave = now;
          play("hi", "hover");
        });
      }
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden && playing) stop();
    });
  }

  /* ---------------- Cookie consent ----------------
   * Banner shows only to visitors in a European timezone who have not chosen
   * yet (Google's own IP-based region default keeps analytics off for the
   * EEA, UK and Switzerland until they accept). "Cookie settings" in the
   * footer reopens it for anyone.
   */
  var consent = $("consent");
  var consentSettings = $("cookie-settings");

  if (consent && window.siteConsent) {
    var tz = "";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (e) {
      tz = "";
    }
    if (!window.siteConsent.get() && /^(Europe|Atlantic\/(Reykjavik|Canary|Madeira|Faroe))\//.test(tz)) {
      consent.hidden = false;
    }
    consent.addEventListener("click", function (e) {
      var btn = e.target instanceof Element ? e.target.closest("[data-consent]") : null;
      if (!btn) return;
      window.siteConsent.set(btn.getAttribute("data-consent"));
      consent.hidden = true;
      if (consentSettings) consentSettings.focus();
    });
    if (consentSettings) {
      consentSettings.addEventListener("click", function () {
        consent.hidden = false;
        var first = consent.querySelector("[data-consent]");
        if (first) first.focus();
      });
    }
  }

  /* ---------------- Click tracking ----------------
   * One delegated listener; derives the event from the link itself, so the
   * markup needs no tracking attributes.
   */
  function sectionOf(el) {
    var sec = el.closest("section[id], header, footer");
    if (!sec) return "page";
    if (sec.id) return sec.id;
    return sec.tagName === "HEADER" ? "header" : "footer";
  }

  doc.addEventListener("click", function (e) {
    var a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!a) return;
    var href = a.getAttribute("href") || "";
    var where = sectionOf(a);
    var label = (a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60);

    if (/\.pdf($|\?)/i.test(href)) {
      track("resume_download", { link_location: where });
    } else if (href.indexOf("mailto:") === 0) {
      track("contact_click", { method: "email", link_location: where });
    } else if (href.indexOf("tel:") === 0) {
      track("contact_click", { method: "phone", link_location: where });
    } else if (/calendly\.com/.test(href)) {
      track("contact_click", { method: "calendly", link_location: where });
    } else if (/linkedin\.com/.test(href)) {
      track("contact_click", { method: "linkedin", link_location: where });
    } else if (a.closest(".project, .mini-card")) {
      var card = a.closest(".project, .mini-card");
      var h = card.querySelector("h3, h4");
      track("project_link_click", { project: h ? h.textContent.trim() : "unknown", link_text: label });
    } else if (/^https:\/\/github\.com\/chaitanyaaggarwal9\/?$/.test(href)) {
      track("contact_click", { method: "github", link_location: where });
    } else if (href.charAt(0) === "#" && href.length > 1) {
      if (a.closest("nav")) track("nav_click", { section: href.slice(1), link_location: where });
      else if (a.classList.contains("btn")) track("cta_click", { target: href.slice(1), link_location: where });
    }
  });

  /* ---------------- Section views ----------------
   * Fires once per section when its top reaches the middle of the screen
   * (works for sections of any height): shows how far visitors read.
   */
  if ("IntersectionObserver" in window) {
    var seen = {};
    var sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var id = entry.target.id;
          if (entry.isIntersecting && !seen[id]) {
            seen[id] = true;
            track("section_view", { section: id });
            sectionObserver.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -50% 0px", threshold: 0 }
    );
    doc.querySelectorAll("main > section[id]").forEach(function (sec) {
      if (sec.id !== "top") sectionObserver.observe(sec);
    });
  }

  /* ---------------- Portfolio assistant ---------------- */
  var launcher = $("assistant-launcher");
  var panel = $("assistant-panel");
  var closeBtn = $("assistant-close");
  var log = $("assistant-log");
  var form = $("assistant-form");
  var input = $("assistant-input");
  var suggestions = $("assistant-suggestions");
  var modeEl = $("assistant-mode");
  var footEl = $("assistant-foot");

  if (!launcher || !panel || !log || !form || !input) return;

  var profile = null;
  var profilePromise = null;
  var aiAvailable = true; /* flips to false after the first 404/503/network error */
  var busy = false;
  var history = [];
  var sendBtn = form.querySelector("button[type=submit]");

  function loadProfile() {
    if (profile) return Promise.resolve(profile);
    if (!profilePromise) {
      profilePromise = fetch("data/profile.json", { credentials: "same-origin" })
        .then(function (r) {
          if (!r.ok) throw new Error("profile " + r.status);
          return r.json();
        })
        .then(function (data) {
          profile = data;
          renderSuggestions();
          return data;
        })
        .catch(function () {
          profilePromise = null;
          return null;
        });
    }
    return profilePromise;
  }

  function renderSuggestions() {
    if (!suggestions || !profile || !Array.isArray(profile.faq)) return;
    suggestions.textContent = "";
    profile.faq.forEach(function (item) {
      var b = doc.createElement("button");
      b.type = "button";
      b.textContent = item.q;
      b.addEventListener("click", function () {
        ask(item.q, "suggestion");
      });
      suggestions.appendChild(b);
    });
  }

  function setMode(mode) {
    if (!modeEl) return;
    modeEl.setAttribute("data-mode", mode);
    if (mode === "ai") {
      modeEl.textContent = "AI answers, grounded in my resume";
      if (footEl) footEl.textContent = "AI answers can be wrong. For anything important, email chaitanyaaggarwal9@gmail.com.";
    } else {
      modeEl.textContent = "Portfolio FAQ: prepared answers";
      if (footEl) footEl.textContent = "These are prepared answers, not a live AI. For anything else, email chaitanyaaggarwal9@gmail.com.";
    }
  }

  function scrollLog() {
    log.scrollTop = log.scrollHeight;
  }

  function addMessage(role, text, note) {
    var wrap = doc.createElement("div");
    wrap.className = "msg " + (role === "user" ? "msg-user" : "msg-bot");
    var p = doc.createElement("p");
    p.textContent = text;
    wrap.appendChild(p);
    if (note) {
      var n = doc.createElement("p");
      n.className = "msg-note";
      n.textContent = note;
      wrap.appendChild(n);
    }
    log.appendChild(wrap);
    scrollLog();
    return wrap;
  }

  function addTyping() {
    var t = doc.createElement("div");
    t.className = "msg msg-bot msg-typing";
    t.setAttribute("aria-label", "Assistant is typing");
    t.appendChild(doc.createElement("i"));
    t.appendChild(doc.createElement("i"));
    t.appendChild(doc.createElement("i"));
    log.appendChild(t);
    scrollLog();
    return t;
  }

  /* Keyword matcher over the FAQ in data/profile.json. */
  var lastTopic = "none";

  function faqAnswer(question) {
    lastTopic = "none";
    if (!profile || !Array.isArray(profile.faq)) {
      return "I couldn't load my answers just now. Please email chaitanyaaggarwal9@gmail.com.";
    }
    var q = " " + question.toLowerCase().replace(/[^a-z0-9.+/#\- ]+/g, " ") + " ";
    var best = null;
    var bestScore = 0;
    profile.faq.forEach(function (item) {
      if (item.q.toLowerCase() === question.toLowerCase().trim()) {
        best = item;
        bestScore = 100;
        return;
      }
      var score = 0;
      (item.keywords || []).forEach(function (k) {
        var kw = k.toLowerCase();
        if (kw.indexOf(" ") > -1 || kw.length > 4 ? q.indexOf(kw) > -1 : q.indexOf(" " + kw + " ") > -1) {
          score += kw.length > 4 ? 2 : 1;
        }
      });
      if (score > bestScore) {
        best = item;
        bestScore = score;
      }
    });
    if (best && bestScore > 0) {
      lastTopic = best.id;
      return best.a;
    }
    return "I don't have a prepared answer for that. Try one of the suggested questions, or email chaitanyaaggarwal9@gmail.com and I'll reply directly.";
  }

  function askAI(messages) {
    var controller = "AbortController" in window ? new AbortController() : null;
    var timer = controller
      ? window.setTimeout(function () {
          controller.abort();
        }, 25000)
      : 0;
    return fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: messages }),
      signal: controller ? controller.signal : undefined
    })
      .then(function (r) {
        return r
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            return { status: r.status, data: data };
          });
      })
      .finally(function () {
        window.clearTimeout(timer);
      });
  }

  function setBusy(state) {
    busy = state;
    if (sendBtn) sendBtn.disabled = state;
    log.setAttribute("aria-busy", String(state));
  }

  function ask(raw, source) {
    var question = String(raw || "").trim().slice(0, 600);
    if (!question || busy) return;
    source = source || "typed";
    addMessage("user", question);
    input.value = "";
    autosize();
    setBusy(true);
    var typing = addTyping();

    loadProfile()
      .then(function () {
        if (!aiAvailable) return null;
        var msgs = history.concat([{ role: "user", content: question }]).slice(-8);
        return askAI(msgs).catch(function () {
          return { status: 0, data: {} };
        });
      })
      .then(function (res) {
        typing.remove();
        if (res && res.status === 200 && res.data && typeof res.data.reply === "string") {
          setMode("ai");
          track("assistant_question", { source: source, mode: "ai" });
          history.push({ role: "user", content: question }, { role: "assistant", content: res.data.reply });
          history = history.slice(-8);
          addMessage("bot", res.data.reply);
          return;
        }
        if (res && res.status === 429) {
          addMessage("bot", faqAnswer(question), "Too many questions in a short time, so this is a prepared answer.");
          track("assistant_question", { source: source, mode: "rate_limited", topic: lastTopic });
          return;
        }
        if (res) aiAvailable = false;
        setMode("faq");
        addMessage("bot", faqAnswer(question));
        track("assistant_question", { source: source, mode: "faq", topic: lastTopic });
      })
      .finally(function () {
        setBusy(false);
      });
  }

  function autosize() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 120) + "px";
  }

  function openPanel() {
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    track("assistant_open");
    loadProfile();
    input.focus();
    scrollLog();
  }

  function closePanel() {
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  }

  launcher.addEventListener("click", openPanel);
  if (closeBtn) closeBtn.addEventListener("click", closePanel);

  panel.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      closePanel();
    }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    ask(input.value, "typed");
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      ask(input.value, "typed");
    }
  });

  input.addEventListener("input", autosize);
})();
