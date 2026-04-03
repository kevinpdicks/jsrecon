// JSRecon - DevTools Panel Script
"use strict";

// ─── Constants ────────────────────────────────────────────────────────────────

const INTERESTING_HEADERS = [
  "x-powered-by", "server", "x-generator", "x-drupal-cache",
  "x-wordpress-cache", "x-shopify-stage", "x-nextjs-cache",
  "x-vercel-id", "x-vercel-cache", "x-amz-cf-id", "cf-cache-status",
  "x-frame-options", "content-security-policy", "x-content-type-options",
  "via", "x-cache", "x-aspnet-version", "x-aspnetmvc-version",
  "x-runtime", "x-rack-cache", "x-request-id", "x-correlation-id",
];

const HEADER_HINTS = {
  "x-powered-by": [
    { re: /next\.js/i,    label: "Next.js",  color: "#ffffff" },
    { re: /express/i,     label: "Express",  color: "#68d391" },
    { re: /php/i,         label: "PHP",      color: "#818cf8" },
    { re: /asp\.net/i,    label: "ASP.NET",  color: "#60a5fa" },
    { re: /django/i,      label: "Django",   color: "#4ade80" },
    { re: /rails/i,       label: "Rails",    color: "#f87171" },
    { re: /nuxt/i,        label: "Nuxt",     color: "#00dc82" },
    { re: /fastify/i,     label: "Fastify",  color: "#fbbf24" },
    { re: /koa/i,         label: "Koa",      color: "#a3e635" },
  ],
  server: [
    { re: /nginx/i,      label: "Nginx",      color: "#4ade80" },
    { re: /apache/i,     label: "Apache",     color: "#f87171" },
    { re: /caddy/i,      label: "Caddy",      color: "#22d3ee" },
    { re: /cloudflare/i, label: "Cloudflare", color: "#f97316" },
    { re: /iis/i,        label: "IIS",        color: "#60a5fa" },
    { re: /vercel/i,     label: "Vercel",     color: "#ffffff" },
    { re: /netlify/i,    label: "Netlify",    color: "#00c7b7" },
    { re: /gunicorn/i,   label: "Gunicorn",   color: "#4ade80" },
    { re: /uwsgi/i,      label: "uWSGI",      color: "#a78bfa" },
    { re: /openresty/i,  label: "OpenResty",  color: "#4ade80" },
  ],
  "x-generator": [
    { re: /gatsby/i,     label: "Gatsby",     color: "#663399" },
    { re: /nuxt/i,       label: "Nuxt",       color: "#00dc82" },
    { re: /next/i,       label: "Next.js",    color: "#ffffff" },
    { re: /wordpress/i,  label: "WordPress",  color: "#21759b" },
    { re: /drupal/i,     label: "Drupal",     color: "#0678be" },
    { re: /jekyll/i,     label: "Jekyll",     color: "#f87171" },
    { re: /hugo/i,       label: "Hugo",       color: "#ff4088" },
    { re: /astro/i,      label: "Astro",      color: "#ff5d01" },
  ],
};

// ─── State ────────────────────────────────────────────────────────────────────

let currentResult = null;
let currentHeaders = null;
let allScriptsData = [];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function $(id) { return document.getElementById(id); }
function show(el) { el?.classList.remove("hidden"); }
function hide(el) { el?.classList.add("hidden"); }

function trimPath(url) {
  try {
    const u = new URL(url);
    return u.pathname + (u.search || "");
  } catch (_) {
    return url;
  }
}

function resolveHint(headerName, value) {
  const hints = HEADER_HINTS[headerName] || [];
  return hints.find((h) => h.re.test(value)) || null;
}

// ─── JSON syntax highlighter ──────────────────────────────────────────────────

function syntaxHighlight(json) {
  return json
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(
      /("(\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
      (match) => {
        let cls = "json-num";
        if (/^"/.test(match)) cls = /:$/.test(match) ? "json-key" : "json-str";
        else if (/true|false/.test(match)) cls = "json-bool";
        else if (/null/.test(match)) cls = "json-null";
        return `<span class="${cls}">${match}</span>`;
      }
    );
}

// ─── Tab switching ────────────────────────────────────────────────────────────

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    const panel = $(`tab-${btn.dataset.tab}`);
    panel?.classList.remove("hidden");
    panel?.classList.add("active");
  });
});

// ─── Render: Frameworks ───────────────────────────────────────────────────────

function renderFrameworks(detected) {
  const grid = $("fw-grid");
  grid.innerHTML = "";

  if (!detected || detected.length === 0) {
    show($("fw-empty"));
    return;
  }
  hide($("fw-empty"));

  for (const fw of detected) {
    const card = document.createElement("div");
    card.className = "fw-card";
    card.style.setProperty("--fw-color", fw.color);

    const viaMap = { globals: "window globals", scripts: "script tags", both: "globals + scripts" };
    const viaText = viaMap[fw.detectedVia] || fw.detectedVia;
    const typeLabel = fw.type === "meta-framework" ? "meta-fw" : fw.type;

    const scriptsHtml = fw.scripts.length > 0
      ? fw.scripts.map((s) => `
          <div class="fw-script-row" data-url="${s}">
            <span class="fw-script-path">${trimPath(s)}</span>
            <span style="font-size:9px;color:var(--muted)">↗</span>
          </div>`).join("")
      : `<span class="fw-no-scripts">No associated script files found</span>`;

    card.innerHTML = `
      <div class="fw-card-header">
        <div class="fw-color-bar"></div>
        <span class="fw-name">${fw.name}</span>
        ${fw.version ? `<span class="fw-version">v${fw.version}</span>` : ""}
        <span class="fw-type">${typeLabel}</span>
      </div>
      <div class="fw-card-body">
        <div class="fw-meta">
          <div class="fw-meta-item">
            <span class="fw-meta-label">detected via</span>
            <span class="fw-meta-val">${viaText}</span>
          </div>
          <div class="fw-meta-item">
            <span class="fw-meta-label">scripts</span>
            <span class="fw-meta-val">${fw.scripts.length}</span>
          </div>
        </div>
        ${fw.scripts.length > 0 ? `<div class="fw-scripts-label">Associated Files</div>` : ""}
        <div class="fw-script-list">${scriptsHtml}</div>
      </div>`;

    // Script row clicks → open in new tab
    card.querySelectorAll(".fw-script-row").forEach((row) => {
      row.addEventListener("click", () => browser.runtime.sendMessage({ type: 'OPEN_TAB', url: row.dataset.url }));
    });

    grid.appendChild(card);
  }
}

// ─── Render: Scripts ──────────────────────────────────────────────────────────

function buildScriptRows(detected, allScripts) {
  const scriptToFw = {};
  for (const fw of detected) {
    for (const s of fw.scripts) scriptToFw[s] = fw;
  }

  allScriptsData = allScripts.map((url) => ({
    url,
    path: trimPath(url),
    fw: scriptToFw[url] || null,
  }));
}

function renderScripts(filter = "", showUntagged = true) {
  const tbody = $("scripts-tbody");
  tbody.innerHTML = "";

  const lc = filter.toLowerCase();
  const rows = allScriptsData.filter((s) => {
    if (!showUntagged && !s.fw) return false;
    if (lc && !s.url.toLowerCase().includes(lc)) return false;
    return true;
  });

  if (rows.length === 0) {
    show($("scripts-empty"));
    return;
  }
  hide($("scripts-empty"));

  for (const s of rows) {
    const tr = document.createElement("tr");

    const tagHtml = s.fw
      ? `<span class="fw-tag" style="background:color-mix(in srgb,${s.fw.color} 15%,transparent);color:${s.fw.color};border:1px solid color-mix(in srgb,${s.fw.color} 30%,transparent)">${s.fw.name}</span>`
      : `<span class="fw-tag tag-untagged">—</span>`;

    tr.innerHTML = `
      <td>${tagHtml}</td>
      <td class="td-path">${s.path}</td>
      <td class="td-url" title="${s.url}">${s.url}</td>`;

    tr.querySelector(".td-url").addEventListener("click", () => {
      browser.runtime.sendMessage({ type: 'OPEN_TAB', url: s.url });
    });

    tbody.appendChild(tr);
  }
}

// ─── Render: Headers ──────────────────────────────────────────────────────────

function renderHeaders(headers) {
  const tbody = $("headers-tbody");
  const hintBar = $("header-hint-bar");
  tbody.innerHTML = "";

  if (!headers) {
    show($("headers-empty"));
    hide(hintBar);
    return;
  }

  const relevant = INTERESTING_HEADERS.filter((h) => headers[h]);
  if (relevant.length === 0) {
    show($("headers-empty"));
    hide(hintBar);
    return;
  }
  hide($("headers-empty"));

  // Collect hints for summary bar
  const hints = [];
  for (const key of relevant) {
    const hint = resolveHint(key, headers[key]);
    if (hint && !hints.find((h) => h.label === hint.label)) hints.push(hint);
  }

  if (hints.length > 0) {
    show(hintBar);
    hintBar.innerHTML = `<span class="hint-label">Detected:</span>` +
      hints.map((h) => `<span class="hint-chip" style="background:color-mix(in srgb,${h.color} 15%,transparent);color:${h.color};border:1px solid color-mix(in srgb,${h.color} 30%,transparent)">${h.label}</span>`).join("");
  } else {
    hide(hintBar);
  }

  for (const key of relevant) {
    const val = headers[key];
    const hint = resolveHint(key, val);
    const tr = document.createElement("tr");
    if (hint) tr.classList.add("tr-highlight");

    tr.innerHTML = `
      <td class="td-header-key">${key}</td>
      <td class="td-header-val">${val}</td>
      <td class="td-hint">${hint ? `<span class="hint-badge">${hint.label}</span>` : ""}</td>`;

    tbody.appendChild(tr);
  }
}

// ─── Render: Raw JSON ─────────────────────────────────────────────────────────

function renderRaw() {
  const payload = {
    scannedAt: new Date().toISOString(),
    pageUrl: currentResult?.pageUrl,
    pageTitle: currentResult?.title,
    metaGenerator: currentResult?.metaGenerator,
    frameworks: currentResult?.detected || [],
    scripts: {
      total: currentResult?.allScripts?.length || 0,
      files: currentResult?.allScripts || [],
    },
    headers: currentHeaders || {},
  };

  $("raw-output").innerHTML = syntaxHighlight(JSON.stringify(payload, null, 2));
}

// ─── Status bar ───────────────────────────────────────────────────────────────

function updateStatus() {
  const fwCount = currentResult?.detected?.length ?? 0;
  const scriptCount = currentResult?.allScripts?.length ?? 0;
  const headerCount = currentHeaders ? Object.keys(currentHeaders).filter((h) => INTERESTING_HEADERS.includes(h)).length : 0;

  $("status-fw").textContent = `${fwCount} framework${fwCount !== 1 ? "s" : ""}`;
  $("status-scripts").textContent = `${scriptCount} script${scriptCount !== 1 ? "s" : ""}`;
  $("status-headers").textContent = `${headerCount} header${headerCount !== 1 ? "s" : ""}`;
  $("status-time").textContent = `scanned ${new Date().toLocaleTimeString()}`;
}

// ─── Main detection flow ──────────────────────────────────────────────────────

async function runDetection() {
  show($("state-loading"));
  hide($("state-error"));
  hide($("panels"));

  try {
    const tabId = browser.devtools.inspectedWindow.tabId;

    // Get tab URL + run detection via background (browser.tabs unavailable in devtools panel)
    const tabInfoResp = await browser.runtime.sendMessage({ type: "GET_TAB_INFO", tabId });
    if (tabInfoResp?.url) {
      try {
        const u = new URL(tabInfoResp.url);
        $("page-host").textContent = u.hostname + (u.port ? `:${u.port}` : "");
      } catch (_) {
        $("page-host").textContent = tabInfoResp.url;
      }
    }

    // Headers from background
    const headerResp = await browser.runtime.sendMessage({ type: "GET_HEADERS", tabId });
    currentHeaders = headerResp?.data?.headers || null;

    // Run content script detection via background script (has tabs API access)
    const detectionResp = await browser.runtime.sendMessage({ type: "RUN_DETECTION_IN_TAB", tabId });
    let result = detectionResp?.result || null;

    if (!result) {
      throw new Error("Cannot inject into this page — try a regular HTTP/HTTPS tab.");
    }

    currentResult = result;

    const detected = result?.detected || [];
    const allScripts = result?.allScripts || [];

    buildScriptRows(detected, allScripts);

    // Render all panels
    renderFrameworks(detected);
    renderScripts($("script-filter").value, $("toggle-untagged").checked);
    renderHeaders(currentHeaders);
    renderRaw();
    updateStatus();

    hide($("state-loading"));
    show($("panels"));

  } catch (err) {
    hide($("state-loading"));
    show($("state-error"));
    $("error-msg").textContent = err.message || "Unknown error";
  }
}

// ─── Event listeners ──────────────────────────────────────────────────────────

$("rescan-btn").addEventListener("click", runDetection);

$("export-btn").addEventListener("click", () => {
  const payload = {
    scannedAt: new Date().toISOString(),
    pageUrl: currentResult?.pageUrl,
    frameworks: currentResult?.detected || [],
    scripts: currentResult?.allScripts || [],
    headers: currentHeaders || {},
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `jsrecon-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

$("copy-json-btn").addEventListener("click", () => {
  const payload = {
    scannedAt: new Date().toISOString(),
    pageUrl: currentResult?.pageUrl,
    frameworks: currentResult?.detected || [],
    scripts: currentResult?.allScripts || [],
    headers: currentHeaders || {},
  };
  navigator.clipboard.writeText(JSON.stringify(payload, null, 2)).then(() => {
    const confirm = $("copy-confirm");
    show(confirm);
    setTimeout(() => hide(confirm), 2000);
  });
});

$("script-filter").addEventListener("input", (e) => {
  renderScripts(e.target.value, $("toggle-untagged").checked);
});

$("toggle-untagged").addEventListener("change", (e) => {
  renderScripts($("script-filter").value, e.target.checked);
});

// ─── Auto-rescan on navigation ────────────────────────────────────────────────

browser.devtools.network?.onNavigated?.addListener(() => {
  // Small delay to let headers be captured
  setTimeout(runDetection, 600);
});

// ─── Init ─────────────────────────────────────────────────────────────────────
runDetection();
