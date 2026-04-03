// JSRecon - Popup Script

const INTERESTING_HEADERS = [
  "x-powered-by",
  "server",
  "x-generator",
  "x-drupal-cache",
  "x-wordpress-cache",
  "x-shopify-stage",
  "x-nextjs-cache",
  "x-vercel-id",
  "x-vercel-cache",
  "x-amz-cf-id",
  "cf-cache-status",
  "x-frame-options",
  "content-security-policy",
  "x-content-type-options",
  "via",
  "x-cache",
];

const HEADER_FRAMEWORK_HINTS = {
  "x-powered-by": [
    { pattern: /next\.js/i, label: "Next.js" },
    { pattern: /express/i, label: "Express" },
    { pattern: /php/i, label: "PHP" },
    { pattern: /asp\.net/i, label: "ASP.NET" },
    { pattern: /django/i, label: "Django" },
    { pattern: /rails/i, label: "Rails" },
    { pattern: /nuxt/i, label: "Nuxt" },
  ],
  server: [
    { pattern: /nginx/i, label: "Nginx" },
    { pattern: /apache/i, label: "Apache" },
    { pattern: /caddy/i, label: "Caddy" },
    { pattern: /cloudflare/i, label: "Cloudflare" },
    { pattern: /iis/i, label: "IIS" },
    { pattern: /vercel/i, label: "Vercel" },
    { pattern: /netlify/i, label: "Netlify" },
  ],
  "x-generator": [
    { pattern: /gatsby/i, label: "Gatsby" },
    { pattern: /nuxt/i, label: "Nuxt" },
    { pattern: /next/i, label: "Next.js" },
    { pattern: /wordpress/i, label: "WordPress" },
    { pattern: /drupal/i, label: "Drupal" },
    { pattern: /jekyll/i, label: "Jekyll" },
    { pattern: /hugo/i, label: "Hugo" },
    { pattern: /astro/i, label: "Astro" },
  ],
};

// ─── DOM helpers ─────────────────────────────────────────────────────────────

function $(id) { return document.getElementById(id); }

function showState(name) {
  ["loading", "empty", "error", "results"].forEach((s) => {
    const el = $(`state-${s}`);
    if (!el) return;
    if (s === name) {
      el.classList.remove("hidden");
    } else {
      el.classList.add("hidden");
    }
  });
}

function trimUrl(url) {
  try {
    const u = new URL(url);
    const path = u.pathname + (u.search || "");
    return path.length > 60 ? "…" + path.slice(-58) : path;
  } catch (_) {
    return url.length > 60 ? url.slice(0, 58) + "…" : url;
  }
}

// ─── Render helpers ───────────────────────────────────────────────────────────

function renderFrameworks(detected) {
  const list = $("frameworks-list");
  list.innerHTML = "";
  $("fw-count").textContent = detected.length;

  for (const fw of detected) {
    const card = document.createElement("div");
    card.className = "fw-card";
    card.style.setProperty("--fw-color", fw.color);

    const versionHtml = fw.version
      ? `<span class="fw-version">v${fw.version}</span>`
      : "";

    const typeLabel = fw.type === "meta-framework" ? "meta" : fw.type;

    const viaMap = { globals: "window globals", scripts: "script tags", both: "globals + scripts" };
    const viaText = viaMap[fw.detectedVia] || fw.detectedVia;

    const scriptsHtml = fw.scripts.length > 0
      ? `<div class="fw-scripts">
          ${fw.scripts.map((s) => `<div class="fw-script-item" title="${s}" data-url="${s}">${trimUrl(s)}</div>`).join("")}
        </div>`
      : "";

    card.innerHTML = `
      <div class="fw-header">
        <span class="fw-name">${fw.name}</span>
        ${versionHtml}
        <span class="fw-type-badge">${typeLabel}</span>
      </div>
      <div class="fw-via">detected via <span>${viaText}</span></div>
      ${scriptsHtml}
    `;

    list.appendChild(card);
  }
}

function renderHeaders(headers) {
  const list = $("headers-list");
  list.innerHTML = "";

  if (!headers) {
    list.innerHTML = '<div class="no-data">No headers captured for this tab</div>';
    return;
  }

  const relevant = INTERESTING_HEADERS.filter((h) => headers[h]);

  if (relevant.length === 0) {
    list.innerHTML = '<div class="no-data">No relevant headers found</div>';
    return;
  }

  for (const key of relevant) {
    const val = headers[key];
    const hints = HEADER_FRAMEWORK_HINTS[key] || [];
    const matchedHint = hints.find((h) => h.pattern.test(val));

    const item = document.createElement("div");
    item.className = "mono-item";
    item.innerHTML = `
      <span class="mono-key">${key}</span>
      <span class="mono-val" title="${val}">${val.length > 50 ? val.slice(0, 48) + "…" : val}</span>
      ${matchedHint ? `<span class="header-hint">${matchedHint.label}</span>` : ""}
    `;
    list.appendChild(item);
  }
}

function renderScripts(detected, allScripts) {
  const list = $("scripts-list");
  list.innerHTML = "";
  $("script-count").textContent = allScripts.length;

  if (allScripts.length === 0) {
    list.innerHTML = '<div class="no-data">No external scripts found</div>';
    return;
  }

  // Build map: script url → framework name
  const scriptToFw = {};
  for (const fw of detected) {
    for (const s of fw.scripts) {
      scriptToFw[s] = fw;
    }
  }

  for (const src of allScripts) {
    const fw = scriptToFw[src];
    const item = document.createElement("div");
    item.className = `script-item ${fw ? "script-tagged" : "script-other"}`;
    item.title = src;
    item.dataset.url = src;

    const tagHtml = fw
      ? `<span class="tag-pill" style="background: color-mix(in srgb, ${fw.color} 15%, transparent); color: ${fw.color};">${fw.name}</span>`
      : "";

    item.innerHTML = `${tagHtml}${trimUrl(src)}`;
    list.appendChild(item);
  }
}

// ─── Collapsible sections ─────────────────────────────────────────────────────

function setupCollapsibles() {
  document.querySelectorAll(".section-header.collapsible").forEach((header) => {
    header.addEventListener("click", () => {
      const targetId = header.dataset.target;
      const body = $(targetId);
      if (!body) return;
      const collapsed = body.classList.toggle("collapsed");
      header.classList.toggle("collapsed", collapsed);
    });
  });
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function runDetection() {
  showState("loading");

  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id) {
      showState("error");
      $("error-msg").textContent = "No active tab found";
      return;
    }

    // Update page host
    try {
      const u = new URL(tab.url);
      $("page-host").textContent = u.hostname + (u.port ? `:${u.port}` : "");
    } catch (_) {
      $("page-host").textContent = tab.url || "";
    }

    // Get response headers from background
    const headerResponse = await browser.runtime.sendMessage({
      type: "GET_HEADERS",
      tabId: tab.id,
    });

    const headers = headerResponse?.data?.headers || null;

    // Run content script detection via background (consistent with devtools panel)
    const detectionResp = await browser.runtime.sendMessage({
      type: "RUN_DETECTION_IN_TAB",
      tabId: tab.id,
    });
    const result = detectionResp?.result || null;

    if (!result) {
      showState("error");
      $("error-msg").textContent = "Cannot scan this page (try reloading the tab first)";
      return;
    }

    const detected = result?.detected || [];
    const allScripts = result?.allScripts || [];
    const metaGenerator = result?.metaGenerator;

    // Show meta generator if present
    if (metaGenerator) {
      const existing = document.getElementById("meta-row");
      if (!existing) {
        const row = document.createElement("div");
        row.id = "meta-row";
        row.className = "meta-row";
        row.innerHTML = `<span class="meta-label">generator</span><span>${metaGenerator}</span>`;
        $("page-info").after(row);
      }
    }

    if (detected.length === 0 && allScripts.length === 0 && !headers) {
      showState("empty");
      return;
    }

    showState("results");
    renderFrameworks(detected);
    renderHeaders(headers);
    renderScripts(detected, allScripts);

    // Click script items to open in new tab
    document.querySelectorAll("[data-url]").forEach((el) => {
      el.addEventListener("click", () => {
        browser.tabs.create({ url: el.dataset.url });
      });
    });

  } catch (err) {
    showState("error");
    $("error-msg").textContent = err.message || "Unknown error";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setupCollapsibles();
  runDetection();

  $("refresh-btn").addEventListener("click", runDetection);
});
