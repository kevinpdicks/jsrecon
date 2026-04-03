// JSRecon - Content Script
// Inspects the page DOM, window globals, and script tags to fingerprint frameworks

(function () {
  "use strict";

  // ─── Framework Fingerprints ───────────────────────────────────────────────

  const FRAMEWORK_CHECKS = [
    // ── Frontend ──────────────────────────────────────────────
    {
      id: "react",
      name: "React",
      type: "frontend",
      color: "#61dafb",
      checks: [
        () => !!window.__REACT_DEVTOOLS_GLOBAL_HOOK__,
        () => !!document.querySelector("[data-reactroot]"),
        () => !!document.querySelector("[data-reactid]"),
        () => {
          const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
          return hook && hook.renderers && hook.renderers.size > 0;
        },
      ],
      scriptPatterns: [/react(?:\.min)?\.js/, /react-dom/, /\/static\/js\/(main|chunk)\./],
      versionFn: () => {
        try {
          const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
          if (hook?.renderers?.size > 0) {
            const renderer = [...hook.renderers.values()][0];
            return renderer?.version || null;
          }
        } catch (_) {}
        return null;
      },
    },
    {
      id: "next",
      name: "Next.js",
      type: "meta-framework",
      color: "#ffffff",
      checks: [
        () => !!window.__NEXT_DATA__,
        () => !!window.next,
        () => !!document.getElementById("__NEXT_DATA__"),
      ],
      scriptPatterns: [/\/_next\/static\//, /_next\/chunks\//],
      versionFn: () => {
        try {
          return window.__NEXT_DATA__?.buildId
            ? null
            : window.next?.version || null;
        } catch (_) {}
        return null;
      },
    },
    {
      id: "vue",
      name: "Vue",
      type: "frontend",
      color: "#42b883",
      checks: [
        () => !!window.Vue,
        () => !!window.__vue_app__,
        () => !!document.querySelector("[data-v-app]"),
        () => {
          const els = document.querySelectorAll("*");
          for (const el of els) {
            if (el.__vue__ || el.__vue_app__) return true;
          }
          return false;
        },
      ],
      scriptPatterns: [/vue(?:\.min)?\.js/, /vue-router/, /vuex/, /pinia/],
      versionFn: () => {
        try {
          return window.Vue?.version || window.__vue_app__?.version || null;
        } catch (_) {}
        return null;
      },
    },
    {
      id: "nuxt",
      name: "Nuxt",
      type: "meta-framework",
      color: "#00dc82",
      checks: [
        () => !!window.__nuxt,
        () => !!window.$nuxt,
        () => !!document.querySelector("#__nuxt"),
      ],
      scriptPatterns: [/\/_nuxt\//, /nuxt-link/, /__nuxt_page__/],
      versionFn: () => null,
    },
    {
      id: "angular",
      name: "Angular",
      type: "frontend",
      color: "#dd0031",
      checks: [
        () => !!window.ng,
        () => typeof window.getAllAngularRootElements === "function",
        () => !!document.querySelector("[ng-version]"),
        () => !!document.querySelector("app-root[ng-version]"),
      ],
      scriptPatterns: [/main\.[a-z0-9]+\.js/, /polyfills\.[a-z0-9]+\.js/, /runtime\.[a-z0-9]+\.js/],
      versionFn: () => {
        try {
          const el = document.querySelector("[ng-version]");
          return el?.getAttribute("ng-version") || null;
        } catch (_) {}
        return null;
      },
    },
    {
      id: "svelte",
      name: "Svelte",
      type: "frontend",
      color: "#ff3e00",
      checks: [
        () => !!window.__svelte,
        () => !!document.querySelector("[class^='svelte-']"),
        () => {
          const styles = document.querySelectorAll("style");
          for (const s of styles) {
            if (s.textContent?.includes("svelte-")) return true;
          }
          return false;
        },
      ],
      scriptPatterns: [/svelte/, /\/_app\/immutable\//],
      versionFn: () => null,
    },
    {
      id: "sveltekit",
      name: "SvelteKit",
      type: "meta-framework",
      color: "#ff3e00",
      checks: [
        () => !!window.__sveltekit_dev,
        () => !!document.querySelector("#svelte"),
        () => !!document.querySelector("[data-sveltekit-preload-data]"),
      ],
      scriptPatterns: [/\/_app\/immutable\//, /\/_app\/version\.json/],
      versionFn: () => null,
    },
    {
      id: "ember",
      name: "Ember",
      type: "frontend",
      color: "#e04e39",
      checks: [() => !!window.Ember, () => !!window.Em],
      scriptPatterns: [/ember(?:\.min)?\.js/, /ember-data/],
      versionFn: () => {
        try {
          return window.Ember?.VERSION || null;
        } catch (_) {}
        return null;
      },
    },
    {
      id: "backbone",
      name: "Backbone.js",
      type: "frontend",
      color: "#002a41",
      checks: [() => !!window.Backbone],
      scriptPatterns: [/backbone(?:\.min)?\.js/],
      versionFn: () => {
        try {
          return window.Backbone?.VERSION || null;
        } catch (_) {}
        return null;
      },
    },
    {
      id: "jquery",
      name: "jQuery",
      type: "library",
      color: "#0769ad",
      checks: [() => !!window.jQuery || !!window.$?.fn?.jquery],
      scriptPatterns: [/jquery(?:\.min)?\.js/, /jquery-\d/],
      versionFn: () => {
        try {
          return window.jQuery?.fn?.jquery || null;
        } catch (_) {}
        return null;
      },
    },
    {
      id: "alpinejs",
      name: "Alpine.js",
      type: "frontend",
      color: "#77c1d2",
      checks: [() => !!window.Alpine, () => !!document.querySelector("[x-data]")],
      scriptPatterns: [/alpine(?:\.min)?\.js/, /alpinejs/],
      versionFn: () => {
        try {
          return window.Alpine?.version || null;
        } catch (_) {}
        return null;
      },
    },
    {
      id: "htmx",
      name: "HTMX",
      type: "library",
      color: "#3d72d7",
      checks: [() => !!window.htmx, () => !!document.querySelector("[hx-get],[hx-post]")],
      scriptPatterns: [/htmx(?:\.min)?\.js/],
      versionFn: () => {
        try {
          return window.htmx?.version || null;
        } catch (_) {}
        return null;
      },
    },
    {
      id: "gatsby",
      name: "Gatsby",
      type: "meta-framework",
      color: "#663399",
      checks: [() => !!window.___gatsby, () => !!document.getElementById("___gatsby")],
      scriptPatterns: [/\/page-data\//, /gatsby/],
      versionFn: () => null,
    },
    {
      id: "astro",
      name: "Astro",
      type: "meta-framework",
      color: "#ff5d01",
      checks: [
        () => !!document.querySelector("[data-astro-cid]"),
        () => !!document.querySelector("astro-island"),
      ],
      scriptPatterns: [/\/_astro\//, /astro/],
      versionFn: () => null,
    },
    {
      id: "remix",
      name: "Remix",
      type: "meta-framework",
      color: "#f44250",
      checks: [
        () => !!window.__remixContext,
        () => !!document.querySelector("[data-remix-run-react]"),
      ],
      scriptPatterns: [/\/build\//, /remix/],
      versionFn: () => null,
    },
  ];

  // ─── Script Collection ────────────────────────────────────────────────────

  function collectScripts() {
    const scripts = [];
    document.querySelectorAll("script[src]").forEach((el) => {
      const src = el.src || el.getAttribute("src");
      if (src) scripts.push(src);
    });
    // Also check inline module scripts for import URLs
    document.querySelectorAll("script[type='module']").forEach((el) => {
      const src = el.src || el.getAttribute("src");
      if (src) scripts.push(src);
    });
    return [...new Set(scripts)];
  }

  // ─── Detection Engine ─────────────────────────────────────────────────────

  function detect() {
    const scripts = collectScripts();
    const detected = [];
    const seenIds = new Set();

    for (const fw of FRAMEWORK_CHECKS) {
      // Skip if already detected (e.g. svelte already found before sveltekit)
      const passed = fw.checks.some((check) => {
        try {
          return check();
        } catch (_) {
          return false;
        }
      });

      // Also check script patterns
      const matchedScripts = scripts.filter((src) =>
        fw.scriptPatterns.some((pattern) => pattern.test(src))
      );

      if (passed || matchedScripts.length > 0) {
        // Avoid duplicate parent + child (e.g. Svelte + SvelteKit both detected)
        if (fw.id === "svelte" && seenIds.has("sveltekit")) continue;

        seenIds.add(fw.id);
        detected.push({
          id: fw.id,
          name: fw.name,
          type: fw.type,
          color: fw.color,
          version: fw.versionFn(),
          detectedVia: passed ? (matchedScripts.length > 0 ? "both" : "globals") : "scripts",
          scripts: matchedScripts,
        });
      }
    }

    // Collect all unassociated scripts (vendor, chunk, main, etc.)
    const associatedScripts = new Set(detected.flatMap((d) => d.scripts));
    const otherScripts = scripts.filter((s) => !associatedScripts.has(s));

    return {
      detected,
      allScripts: scripts,
      otherScripts,
      pageUrl: window.location.href,
      title: document.title,
      metaGenerator: document.querySelector('meta[name="generator"]')?.getAttribute("content") || null,
    };
  }

  // ─── Message Listener ─────────────────────────────────────────────────────

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "RUN_DETECTION") {
      try {
        const result = detect();
        sendResponse({ success: true, result });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    }
    return false;
  });
})();
