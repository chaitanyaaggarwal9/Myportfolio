
(function () {
  "use strict";

  /* ==================================================
     MOBILE NAVIGATION
  ================================================== */

  var hamburger = document.getElementById("hamburger");
  var mobileNav = document.getElementById("mobile-nav");

  function closeMobileNav() {
    if (!hamburger || !mobileNav) return;

    hamburger.classList.remove("is-active");
    mobileNav.classList.remove("is-active");
    hamburger.setAttribute("aria-expanded", "false");
  }

  if (hamburger && mobileNav) {
    hamburger.addEventListener("click", function () {
      var isOpen = hamburger.classList.toggle("is-active");

      mobileNav.classList.toggle("is-active", isOpen);
      hamburger.setAttribute("aria-expanded", String(isOpen));
    });

    mobileNav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeMobileNav);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        closeMobileNav();
      }
    });
  }

  /* ==================================================
     SCROLL REVEAL
  ================================================== */

  var revealTargets = document.querySelectorAll(".reveal");

  var prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  if (
    "IntersectionObserver" in window &&
    revealTargets.length &&
    !prefersReducedMotion
  ) {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.15,
        rootMargin: "0px 0px -60px 0px"
      }
    );

    revealTargets.forEach(function (el) {
      revealObserver.observe(el);
    });
  } else {
    revealTargets.forEach(function (el) {
      el.classList.add("visible");
    });
  }

  /* ==================================================
     TIMELINE PROGRESS
  ================================================== */

  var timelineProgress = document.getElementById(
    "timeline-progress"
  );

  var timeline = document.querySelector(".timeline");

  var ticking = false;

  function updateTimelineProgress() {
    ticking = false;

    if (!timelineProgress || !timeline) return;

    var rect = timeline.getBoundingClientRect();

    if (rect.height <= 0) return;

    var vh = window.innerHeight;
    var scrolled = vh / 2 - rect.top;

    var pct = Math.min(
      100,
      Math.max(0, (scrolled / rect.height) * 100)
    );

    timelineProgress.style.setProperty(
      "--timeline-progress",
      pct + "%"
    );
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateTimelineProgress);
    }
  }

  if (timeline && timelineProgress) {
    window.addEventListener("scroll", onScroll, {
      passive: true
    });

    window.addEventListener("resize", onScroll);

    updateTimelineProgress();
  }

  /* ==================================================
     INTERACTIVE AVATAR

     Namaste on initial load
     Wave on mouse movement
     Dance on click or keyboard activation
  ================================================== */

  var avatarStage = document.getElementById("avatar-stage");
  var heroHint = document.getElementById("hero-hint");

  var idleVideo = document.getElementById("avatar-idle-video");

  var gestureVideo = document.getElementById(
    "avatar-gesture-video"
  );

  if (avatarStage && idleVideo && gestureVideo) {

    var avatarMask = avatarStage.parentElement;
    var reduceMotion = prefersReducedMotion;

    var probe = document.createElement("video");

    var ext = probe.canPlayType(
      'video/webm; codecs="vp9"'
    ) ? "webm" : "mp4";

    var BASE = "Public/video/avatar-";

    var GESTURES = {
      namaste: {
        src: BASE + "namaste." + ext
      },
      hi: {
        src: BASE + "hi." + ext
      },
      dance: {
        src: BASE + "dance." + ext
      }
    };

    idleVideo.muted = true;
    idleVideo.loop = true;
    idleVideo.playsInline = true;

    gestureVideo.muted = true;
    gestureVideo.loop = false;
    gestureVideo.playsInline = true;

    idleVideo.src = BASE + "idle." + ext;

    var current = null;
    var lastWaveAt = 0;
    var WAVE_COOLDOWN = 4000;
    var playbackId = 0;

    function goIdle() {
      playbackId++;
      current = null;

      gestureVideo.onended = null;
      gestureVideo.onerror = null;
      gestureVideo.pause();

      gestureVideo.classList.remove("is-visible");

      idleVideo.classList.add("is-visible");

      if (!reduceMotion) {
        var idlePromise = idleVideo.play();

        if (idlePromise && idlePromise.catch) {
          idlePromise.catch(function () {
            // Keep the current frame visible if autoplay is blocked.
          });
        }
      }
    }

    function play(name, onComplete) {
      var gesture = GESTURES[name];

      if (!gesture) return;

      var activePlayback = ++playbackId;

      current = name;

      gestureVideo.onended = null;
      gestureVideo.onerror = null;

      gestureVideo.pause();

      idleVideo.pause();
      idleVideo.classList.remove("is-visible");

      gestureVideo.classList.remove("is-visible");

      gestureVideo.onended = function () {
        if (activePlayback !== playbackId) return;

        if (current === name) {
          if (typeof onComplete === "function") {
            onComplete();
          } else {
            goIdle();
          }
        }
      };

      gestureVideo.onerror = function () {
        if (activePlayback === playbackId) {
          goIdle();
        }
      };

      gestureVideo.src = gesture.src;
      gestureVideo.classList.add("is-visible");

      var playPromise = gestureVideo.play();

      if (playPromise && playPromise.catch) {
        playPromise.catch(function () {
          if (activePlayback === playbackId) {
            goIdle();
          }
        });
      }
    }

    idleVideo.addEventListener("error", function () {
      if (ext === "webm") {
        ext = "mp4";

        idleVideo.src = BASE + "idle.mp4";

        GESTURES.namaste.src = BASE + "namaste.mp4";
        GESTURES.hi.src = BASE + "hi.mp4";
        GESTURES.dance.src = BASE + "dance.mp4";
      }
    });

    function activateAvatar() {
      play("dance", goIdle);

      if (heroHint) {
        heroHint.style.opacity = "0";
      }
    }

    if (reduceMotion) {
      idleVideo.pause();
      idleVideo.classList.add("is-visible");

    } else {
      play("namaste", goIdle);

      window.addEventListener(
        "mousemove",
        function () {
          if (current !== null || document.hidden) return;

          var now = Date.now();

          if (now - lastWaveAt < WAVE_COOLDOWN) return;

          lastWaveAt = now;

          play("hi", goIdle);
        },
        {
          passive: true
        }
      );
    }

    avatarStage.addEventListener("click", activateAvatar);

    avatarStage.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activateAvatar();
      }
    });

    if (!avatarStage.hasAttribute("tabindex")) {
      avatarStage.setAttribute("tabindex", "0");
    }

    if (!avatarStage.hasAttribute("role")) {
      avatarStage.setAttribute("role", "button");
    }

    if (!avatarStage.hasAttribute("aria-label")) {
      avatarStage.setAttribute(
        "aria-label",
        "Interact with Chaitanya's avatar"
      );
    }

    /* ---------- Avatar 3D Tilt ---------- */

    if (
      avatarMask &&
      !reduceMotion &&
      window.matchMedia("(pointer: fine)").matches
    ) {
      var pressed = false;
      var tiltX = 0;
      var tiltY = 0;

      function applyTilt() {
        avatarMask.style.transform =
          "perspective(900px) " +
          "rotateX(" + tiltX + "deg) " +
          "rotateY(" + tiltY + "deg) " +
          "scale(" + (pressed ? 0.96 : 1) + ")";
      }

      avatarStage.addEventListener(
        "pointermove",
        function (e) {
          var rect = avatarMask.getBoundingClientRect();

          if (!rect.width || !rect.height) return;

          var px =
            (e.clientX - rect.left) / rect.width - 0.5;

          var py =
            (e.clientY - rect.top) / rect.height - 0.5;

          var MAX_TILT = 10;

          tiltY = Math.max(
            -MAX_TILT,
            Math.min(MAX_TILT, px * MAX_TILT * 2)
          );

          tiltX = Math.max(
            -MAX_TILT,
            Math.min(MAX_TILT, -py * MAX_TILT)
          );

          applyTilt();
        }
      );

      avatarStage.addEventListener(
        "pointerleave",
        function () {
          tiltX = 0;
          tiltY = 0;

          applyTilt();
        }
      );

      avatarStage.addEventListener(
        "pointerdown",
        function () {
          pressed = true;
          applyTilt();
        }
      );

      function releaseAvatar() {
        if (pressed) {
          pressed = false;
          applyTilt();
        }
      }

      window.addEventListener("pointerup", releaseAvatar);

      window.addEventListener(
        "pointercancel",
        releaseAvatar
      );

      window.addEventListener("blur", function () {
        pressed = false;
        tiltX = 0;
        tiltY = 0;

        applyTilt();
      });
    }
  }

  /* ==================================================
     AUTOMATIC FOOTER YEAR
  ================================================== */

  var yearEl = document.getElementById("year");

  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  /* ==================================================
     PORTFOLIO ASSISTANT

     Professional information aligned with the
     December 2026 resume.

     Chaitanya Aggarwal
     Technical Product Manager
     AI Products | Cloud Platforms | Developer Tools
  ================================================== */

  var trigger = document.getElementById("assistant-trigger");
  var panel = document.getElementById("assistant-panel");
  var closeBtn = document.getElementById("assistant-close");

  var messages = document.getElementById(
    "assistant-messages"
  );

  var quickPrompts = document.getElementById(
    "quick-prompts"
  );

  /* ==================================================
     PROFESSIONAL KNOWLEDGE BASE
  ================================================== */

  var answers = {

    /* ---------- Professional Experience ---------- */

    experience:
      "I have 7+ years of professional experience across " +
      "technical product management, AI-powered products, " +
      "B2B SaaS, fintech, and business analysis. " +
      "I currently work as a Technical Product Manager " +
      "at METY Foundation, leading a 20-person " +
      "cross-functional team. Previously, I worked at " +
      "MyEdMaster, Handshake AI Solutions, " +
      "Savax Credit Solutions, and PKA Constructions.",

    /* ---------- Current Products ---------- */

    building:
      "I'm currently leading two AI-powered education " +
      "products at METY Foundation: METY Self-Assessment " +
      "(metyfoundation.org) and METY Chess Coach " +
      "(metychesscoach.com). I own product strategy, " +
      "technical roadmaps, AI integrations, infrastructure " +
      "optimization, and cross-functional delivery. " +
      "Independently, I also built Rizo, an open-source " +
      "AI coding assistant, and Rizo Lang, a declarative " +
      "programming language.",

    /* ---------- Professional Strengths ---------- */

    strengths:
      "My strength is connecting business objectives " +
      "with engineering execution. I specialize in " +
      "technical product strategy, 0-to-1 product " +
      "development, AI-powered systems, cloud platforms, " +
      "API requirements, scalability planning, engineering " +
      "governance, and data-driven product decisions. " +
      "I turn complex technical challenges into practical, " +
      "secure, and cost-efficient products.",

    /* ---------- Contact ---------- */

    contact:
      "You can reach me at chaitanyaaggarwal9@gmail.com " +
      "or call me at +1 (202) 569-7467. " +
      "You can also connect with me on LinkedIn at " +
      "linkedin.com/in/chaitanyaagg/ or schedule a " +
      "meeting through the Calendly link in the Contact " +
      "section.",

    /* ---------- Current Role ---------- */

    currentRole:
      "Since October 2026, I have been working as a " +
      "Technical Product Manager at METY Foundation " +
      "in Arlington, Virginia. I lead a 20-person " +
      "cross-functional team across engineering, AI/ML, " +
      "design, and quality assurance. I own the product " +
      "vision, technical roadmap, requirements, KPIs, " +
      "prioritization, and delivery of two AI-powered " +
      "education platforms.",

    /* ---------- METY Foundation ---------- */

    mety:
      "At METY Foundation, I manage METY Self-Assessment " +
      "and METY Chess Coach. My responsibilities include " +
      "product strategy, quarterly roadmaps, technical " +
      "requirements, engineering delivery, AI integration, " +
      "cloud cost optimization, security governance, " +
      "product analytics, and stakeholder management. " +
      "I lead a 20-person cross-functional team and " +
      "reduced production costs by 75%.",

    /* ---------- Self-Assessment Product ---------- */

    selfAssessment:
      "METY Self-Assessment is an AI-powered learning " +
      "platform that helps learners identify knowledge " +
      "gaps and understand their strengths and areas " +
      "for improvement. The platform supports 29 " +
      "languages. I own its technical roadmap and " +
      "authored PRDs covering classroom onboarding, " +
      "role-based access control, assessment workflows, " +
      "AI diagnostic reporting, API contracts, and " +
      "privacy requirements. Visit metyfoundation.org.",

    /* ---------- Chess Coach ---------- */

    chessCoach:
      "METY Chess Coach is an AI-powered chess learning " +
      "product. I oversee product direction, technical " +
      "requirements, feature prioritization, AI " +
      "integration, engineering delivery, and platform " +
      "scalability. The product focuses on helping " +
      "learners develop their chess understanding " +
      "through technology-enabled coaching. " +
      "Visit metychesscoach.com.",

    /* ---------- Key Achievements ---------- */

    achievements:
      "At METY Foundation, I reduced production costs " +
      "by 75%, from $4,000 to $1,000 for a 2,000-user " +
      "base, while leading a 20-person team. At " +
      "MyEdMaster, I improved team effectiveness by " +
      "15%. At Savax Credit Solutions, my work contributed " +
      "to a 20% reduction in non-performing assets, " +
      "25% increase in enterprise upsells, and 40% " +
      "improvement in NPS. At PKA Constructions, I " +
      "helped reduce idle labor costs by 50%.",

    /* ---------- Technical Expertise ---------- */

    technical:
      "My technical experience includes Google Cloud " +
      "Platform, Google Cloud Run, AWS, AWS Bedrock, " +
      "OpenRouter, PostgreSQL, Neon, Netlify, REST APIs, " +
      "TypeScript, GitHub Actions, CI/CD, Claude AI, " +
      "Model Context Protocol (MCP), LLM integrations, " +
      "computer vision, and AI agents. I also work with " +
      "PostHog, Google Analytics 4, SQL, Power BI, " +
      "Jira, Confluence, and Figma.",

    /* ---------- Independent Projects ---------- */

    projects:
      "I independently built two open-source developer " +
      "products: Rizo and Rizo Lang. Rizo is an AI " +
      "coding assistant published on the Visual Studio " +
      "Code Marketplace. Rizo Lang is a declarative " +
      "programming language that generates PostgreSQL " +
      "databases, TypeScript servers, and web pages " +
      "from short specifications. Both products are " +
      "available at rizobot.com.",

    /* ---------- Rizo AI Coding Assistant ---------- */

    rizo:
      "Rizo is an open-source, bring-your-own-key AI " +
      "coding assistant that I independently designed, " +
      "built, and published on the VS Code Marketplace. " +
      "It supports Claude, OpenAI, Gemini, Grok, " +
      "DeepSeek, Qwen, Kimi, Mistral, Z.ai GLM, " +
      "and other model options, including Azure and " +
      "AWS Bedrock accounts. Features include agentic " +
      "file editing, command execution, plan mode, " +
      "inline editing, autocomplete, MCP tools, diff " +
      "previews, command approval, and undo controls. " +
      "No Rizo account or intermediary Rizo server " +
      "is required. Visit rizobot.com/rizobot.",

    /* ---------- Rizo Programming Language ---------- */

    rizolang:
      "Rizo Lang is an open-source declarative " +
      "programming language and compiler that I " +
      "independently developed. It converts .rz " +
      "specifications into PostgreSQL databases, " +
      "TypeScript servers, and web pages. It includes " +
      "built-in authentication, passkeys, role-based " +
      "access control, rate limiting, and audit logging. " +
      "Its language design restricts raw SQL and HTML " +
      "to reduce common injection and cross-site " +
      "scripting risks. Published under Apache 2.0, " +
      "it recorded 983 npm downloads during " +
      "November 16–22, 2026. Install it from npm " +
      "using the package name rizolang.",

    /* ---------- Team Leadership ---------- */

    leadership:
      "I currently lead a 20-person cross-functional " +
      "team across engineering, AI/ML, design, and " +
      "quality assurance. My responsibilities include " +
      "quarterly roadmap planning, backlog prioritization, " +
      "stakeholder alignment, Agile delivery, sprint " +
      "planning, dependency management, technical " +
      "trade-offs, and controlled production releases. " +
      "My approach combines clear product requirements " +
      "with engineering accountability and measurable " +
      "business outcomes.",

    /* ---------- Cloud Infrastructure ---------- */

    cloud:
      "I reduced production infrastructure and AI " +
      "service costs by 75%, from $4,000 to $1,000 " +
      "for a 2,000-user base. I transitioned from " +
      "AWS-based infrastructure to an architecture " +
      "using Google Cloud Run for backend services, " +
      "Netlify for frontend hosting, Neon PostgreSQL " +
      "for database infrastructure, and OpenRouter " +
      "for website AI model access. I also defined " +
      "capacity planning and migration roadmaps based " +
      "on DAU, MAU, scalability, reliability, latency, " +
      "and operational costs.",

    /* ---------- AI Automation ---------- */

    automation:
      "I build Claude-powered AI agents to automate " +
      "internal business and engineering workflows. " +
      "I also optimize AI operating costs through " +
      "model-provider evaluation, subscription-based " +
      "tooling, and controlled AI usage. For internal " +
      "workflows, I transitioned from Claude API usage " +
      "toward Claude Teams. For website AI services, " +
      "I moved from AWS Bedrock to OpenRouter. " +
      "I establish AI guardrails to reduce misuse " +
      "and support responsible AI deployment.",

    /* ---------- AI Product Management ---------- */

    ai:
      "My AI product experience spans LLM integration, " +
      "AI agents, model evaluation, prompt engineering, " +
      "computer vision, AI diagnostic reporting, " +
      "workflow automation, and responsible AI. " +
      "I evaluate AI providers based on quality, cost, " +
      "latency, reliability, scalability, and security. " +
      "My previous work at Handshake AI Solutions " +
      "also involved multimodal AI evaluation and " +
      "RLHF and supervised fine-tuning workflows.",

    /* ---------- Security ---------- */

    security:
      "I implement and establish OWASP-aligned security " +
      "practices, Cloudflare Turnstile bot protection, " +
      "AI misuse guardrails, role-based access control, " +
      "repository rulesets, GitHub branch protection, " +
      "code reviews, and code audits. I also define " +
      "privacy and consent requirements for K-12 " +
      "products, including legal review gates and " +
      "restrictions on sensitive learner data. " +
      "My approach emphasizes secure-by-design " +
      "development and continuous risk management.",

    /* ---------- Engineering Governance ---------- */

    engineering:
      "I established a structured software delivery " +
      "lifecycle using team and feature branches, " +
      "development, testing, and production branches. " +
      "At the end of each sprint, completed features " +
      "move from team branches to development, then " +
      "to testing, and finally to the main production " +
      "branch. I implemented branch-specific GitHub " +
      "Actions triggers, repository rulesets, branch " +
      "protection, code reviews, and code audits to " +
      "reduce redundant CI/CD runs and improve " +
      "engineering governance.",

    /* ---------- Product Analytics ---------- */

    analytics:
      "I use PostHog, Google Analytics 4, SQL, and " +
      "Power BI to support data-driven product decisions. " +
      "I define and monitor product KPIs, OKRs, user " +
      "engagement, adoption, daily active users, monthly " +
      "active users, operational costs, and product " +
      "performance. For education products, I also " +
      "define AI quality and reporting metrics while " +
      "keeping sensitive learner data out of " +
      "third-party analytics.",

    /* ---------- Product Documentation ---------- */

    prd:
      "I author detailed Product Requirements Documents " +
      "(PRDs) covering product objectives, customer " +
      "problems, user journeys, functional requirements, " +
      "user stories, acceptance criteria, API contracts, " +
      "data models, technical architecture, security " +
      "requirements, sprint plans, release criteria, " +
      "KPIs, risks, and dependencies. At METY Foundation, " +
      "I authored two cross-team PRDs covering classroom " +
      "registration, account hierarchy, assessment " +
      "approval, and item-level AI diagnostic reporting.",

    /* ---------- Product Strategy ---------- */

    strategy:
      "My product management approach starts with " +
      "understanding customer problems and business " +
      "objectives. I define product vision, success " +
      "metrics, technical requirements, and roadmaps. " +
      "I then prioritize initiatives based on customer " +
      "value, business impact, feasibility, engineering " +
      "effort, cost, risk, and technical debt. " +
      "I work closely with engineering and stakeholders " +
      "to deliver measurable outcomes.",

    /* ==================================================
       PREVIOUS PROFESSIONAL EXPERIENCE
    ================================================== */

    myedmaster:
      "I worked as a Product Manager at MyEdMaster, LLC " +
      "from August 2025 to September 2026. I led " +
      "0-to-1 development of an AI-powered virtual " +
      "fitness coaching platform across web and mobile. " +
      "My responsibilities included product strategy, " +
      "MVP planning, computer vision requirements, " +
      "personalized coaching features, and cross-functional " +
      "delivery. I also built KPI dashboards that " +
      "improved team effectiveness by 15% and directed " +
      "an internal AI operations assistant.",

    handshake:
      "I worked as a part-time AI/LLM Analyst at " +
      "Handshake AI Solutions from September 2025 " +
      "to June 2026. I contributed to 8+ multimodal " +
      "AI data projects spanning text, images, video, " +
      "and audio. I completed 50+ audio and video " +
      "tasks and reviewed 200+ tasks supporting RLHF " +
      "and supervised fine-tuning evaluation workflows. " +
      "My work focused on accuracy, hallucinations, " +
      "bias, safety, and model quality.",

    savax:
      "I worked as a Product Manager at Savax Credit " +
      "Solutions from August 2020 to July 2023 in " +
      "Gurugram, India. I managed a B2B fintech SaaS " +
      "roadmap, conducted customer and market research, " +
      "evaluated pricing strategies, and defined " +
      "audit-ready product requirements. My work " +
      "contributed to a 20% reduction in non-performing " +
      "assets, 25% increase in enterprise upsells, " +
      "30% reduction in customer onboarding time, " +
      "40% improvement in NPS, and 18% improvement " +
      "in sprint predictability.",

    pka:
      "I worked as a Business Analyst at PKA " +
      "Constructions from May 2016 to July 2020 in " +
      "Delhi, India. I led requirements discovery " +
      "across 50+ construction sites for a workforce " +
      "tracking SaaS solution that achieved 90% " +
      "adoption. I designed executive dashboards " +
      "for budget variance, resource utilization, " +
      "and project performance, helping reduce " +
      "idle labor costs by 50%.",

    previousRoles:
      "My professional journey includes Technical " +
      "Product Manager at METY Foundation, October " +
      "2026 to Present; Product Manager at MyEdMaster, " +
      "August 2025 to September 2026; AI/LLM Analyst " +
      "at Handshake AI Solutions, September 2025 " +
      "to June 2026; Product Manager at Savax Credit " +
      "Solutions, August 2020 to July 2023; and " +
      "Business Analyst at PKA Constructions, " +
      "May 2016 to July 2020.",

    /* ==================================================
       EDUCATION AND PROFESSIONAL DEVELOPMENT
    ================================================== */

    education:
      "I earned my Master of Science in Engineering " +
      "Management, a STEM-designated degree, from " +
      "George Washington University in May 2025, " +
      "graduating with a GPA of 3.80 out of 4.00. " +
      "My academic background combines engineering, " +
      "technology management, business strategy, " +
      "and data-driven decision-making.",

    certifications:
      "My professional certifications include " +
      "Certified Scrum Product Owner (CSPO), " +
      "Oracle AI Vector Certified Professional, " +
      "Oracle Fusion Cloud Applications, Google " +
      "Project Management, and Google Data Analytics.",

    /* ---------- Professional Opportunities ---------- */

    opportunities:
      "I'm interested in opportunities in Technical " +
      "Product Management, AI/ML Product Management, " +
      "Platform Product Management, Developer Tools, " +
      "Cloud Infrastructure, SaaS Product Management, " +
      "and Technical Program Management. I'm particularly " +
      "interested in roles where I can combine product " +
      "strategy, engineering execution, AI innovation, " +
      "and measurable business impact.",

    /* ---------- Professional Differentiator ---------- */

    hire:
      "I bring a combination of business strategy, " +
      "technical product ownership, engineering " +
      "leadership, and hands-on product development. " +
      "I have led a 20-person cross-functional team, " +
      "reduced production costs by 75%, authored " +
      "detailed technical PRDs, established engineering " +
      "governance practices, and independently built " +
      "an AI coding assistant and a programming " +
      "language. I focus on delivering products that " +
      "solve real customer problems while balancing " +
      "scalability, reliability, security, and cost.",

    /* ---------- Portfolio and External Links ---------- */

    portfolio:
      "You can explore my professional portfolio at " +
      "chaitanyaaggarwal.com, my open-source projects " +
      "at rizobot.com, my GitHub repositories at " +
      "github.com/chaitanyaaggarwal9, and my " +
      "professional profile at " +
      "linkedin.com/in/chaitanyaagg/."
  };

  /* ==================================================
     ASSISTANT QUICK PROMPTS

     The original four prompt keys are retained for
     compatibility with your existing HTML.
  ================================================== */

  var promptConfig = [
    {
      key: "experience",
      label: "What is your professional experience?"
    },
    {
      key: "building",
      label: "What are you currently building?"
    },
    {
      key: "strengths",
      label: "What are your strengths?"
    },
    {
      key: "achievements",
      label: "What are your key achievements?"
    },
    {
      key: "technical",
      label: "What are your technical skills?"
    },
    {
      key: "projects",
      label: "What products have you built?"
    },
    {
      key: "leadership",
      label: "What is your leadership experience?"
    },
    {
      key: "cloud",
      label: "How did you reduce cloud costs?"
    },
    {
      key: "automation",
      label: "How do you use AI automation?"
    },
    {
      key: "security",
      label: "What is your security experience?"
    },
    {
      key: "education",
      label: "What is your educational background?"
    },
    {
      key: "contact",
      label: "How can I contact you?"
    }
  ];

  /* ---------- Generate Quick Prompts ---------- */

  if (quickPrompts) {
    quickPrompts.textContent = "";

    promptConfig.forEach(function (prompt) {
      var button = document.createElement("button");

      button.type = "button";
      button.setAttribute("data-q", prompt.key);
      button.textContent = prompt.label;

      quickPrompts.appendChild(button);
    });
  }

  /* ==================================================
     ASSISTANT PANEL CONTROLS
  ================================================== */

  function openPanel() {
    if (!panel || !trigger) return;

    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");

    if (closeBtn) {
      closeBtn.focus();
    }
  }

  function closePanel(restoreFocus) {
    if (!panel || !trigger) return;

    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");

    if (restoreFocus) {
      trigger.focus();
    }
  }

  if (trigger && panel) {
    trigger.setAttribute(
      "aria-expanded",
      String(!panel.hidden)
    );

    trigger.setAttribute(
      "aria-controls",
      "assistant-panel"
    );

    trigger.addEventListener("click", function () {
      if (panel.hidden) {
        openPanel();
      } else {
        closePanel(true);
      }
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        closePanel(true);
      });
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) {
        closePanel(true);
      }
    });

    document.addEventListener("click", function (e) {
      if (
        !panel.hidden &&
        !panel.contains(e.target) &&
        e.target !== trigger &&
        !trigger.contains(e.target)
      ) {
        closePanel(false);
      }
    });
  }

  /* ==================================================
     ASSISTANT MESSAGE RENDERING

     Uses textContent instead of innerHTML to avoid
     interpreting message content as executable HTML.
  ================================================== */

  function appendMessage(question, answer) {
    if (!messages) return;

    var userIcon = document.createElement("div");

    userIcon.className = "clip-mini";
    userIcon.setAttribute("aria-hidden", "true");
    userIcon.textContent = "🙋";

    var userBubble = document.createElement("p");

    userBubble.className = "assistant-bubble";
    userBubble.textContent = question;

    var botIcon = document.createElement("div");

    botIcon.className = "clip-mini";
    botIcon.setAttribute("aria-hidden", "true");
    botIcon.textContent = "💬";

    var botBubble = document.createElement("p");

    botBubble.className = "assistant-bubble";
    botBubble.textContent = answer;

    messages.append(
      userIcon,
      userBubble,
      botIcon,
      botBubble
    );

    window.requestAnimationFrame(function () {
      if (panel) {
        panel.scrollTop = panel.scrollHeight;
      }
    });
  }

  /* ---------- Accessible Message Updates ---------- */

  if (messages) {
    messages.setAttribute("aria-live", "polite");
    messages.setAttribute("aria-atomic", "false");
    messages.setAttribute("role", "log");
  }

  /* ---------- Quick Prompt Event Handling ---------- */

  if (quickPrompts && messages) {
    quickPrompts.addEventListener("click", function (e) {

      if (!(e.target instanceof Element)) return;

      var btn = e.target.closest("button[data-q]");

      if (!btn || !quickPrompts.contains(btn)) return;

      var key = btn.getAttribute("data-q");

      if (
        !Object.prototype.hasOwnProperty.call(
          answers,
          key
        )
      ) {
        return;
      }

      var answer = answers[key];

      appendMessage(btn.textContent, answer);

      btn.disabled = true;
    });
  }

})();
