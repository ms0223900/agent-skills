/**
 * Browser-injectable DOM / computed-style audit for /ui-acceptance.
 *
 * Usage (Playwright example):
 *   const result = await page.evaluate(fs.readFileSync(pathToThisFile, 'utf8') + '\n; return window.__uiAcceptanceAudit();');
 *
 * Or paste the IIFE into agent-browser eval. Returns a plain JSON-serializable object.
 *
 * Does not modify the page beyond temporary reads. Safe to re-run per theme/viewport.
 */
(function uiAcceptanceDomAudit(global) {
  const AA_NORMAL = 4.5;
  const AA_LARGE = 3.0;
  const FAIL_HARD = 3.0;
  const MAX_TEXT_SAMPLES = 40;

  function parseColor(input) {
    if (!input || input === "transparent") return null;
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillStyle = input;
    const computed = ctx.fillStyle;
    const m = String(computed).match(
      /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
    );
    if (!m) return null;
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] === undefined ? 1 : Number(m[4]),
    };
  }

  function srgbToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(color) {
    const r = srgbToLinear(color.r);
    const g = srgbToLinear(color.g);
    const b = srgbToLinear(color.b);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(fg, bg) {
    const L1 = relativeLuminance(fg);
    const L2 = relativeLuminance(bg);
    const lighter = Math.max(L1, L2);
    const darker = Math.min(L1, L2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function blend(fg, bg) {
    const a = fg.a;
    if (a >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
    if (a <= 0) return bg;
    return {
      r: fg.r * a + bg.r * (1 - a),
      g: fg.g * a + bg.g * (1 - a),
      b: fg.b * a + bg.b * (1 - a),
      a: 1,
    };
  }

  function effectiveBackground(el) {
    let node = el;
    while (node && node !== document.documentElement) {
      const bg = parseColor(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0.01) {
        if (bg.a >= 0.99) return { r: bg.r, g: bg.g, b: bg.b, a: 1 };
        const parentBg = effectiveBackground(node.parentElement) || {
          r: 255,
          g: 255,
          b: 255,
          a: 1,
        };
        return blend(bg, parentBg);
      }
      node = node.parentElement;
    }
    const root = parseColor(getComputedStyle(document.documentElement).backgroundColor);
    if (root && root.a > 0.01) return { r: root.r, g: root.g, b: root.b, a: 1 };
    const body = parseColor(getComputedStyle(document.body).backgroundColor);
    if (body && body.a > 0.01) return { r: body.r, g: body.g, b: body.b, a: 1 };
    return { r: 255, g: 255, b: 255, a: 1 };
  }

  function isLargeText(style) {
    const fontSizePx = parseFloat(style.fontSize) || 0;
    const weight = parseInt(style.fontWeight, 10) || 400;
    const bold = weight >= 700;
    // WCAG: ≥18pt (~24px) or ≥14pt (~18.66px) bold
    return fontSizePx >= 24 || (bold && fontSizePx >= 18.66);
  }

  function isVisible(el) {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function cssPath(el) {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && parts.length < 4) {
      let part = node.tagName.toLowerCase();
      if (node.classList && node.classList.length) {
        part +=
          "." +
          Array.from(node.classList)
            .slice(0, 2)
            .map((c) => CSS.escape(c))
            .join(".");
      }
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(" > ");
  }

  function collectTextElements(root) {
    const out = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
    let node = walker.currentNode;
    while (node && out.length < MAX_TEXT_SAMPLES * 3) {
      if (node.childNodes.length) {
        const hasDirectText = Array.from(node.childNodes).some(
          (n) => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0,
        );
        if (hasDirectText && isVisible(node)) out.push(node);
      }
      node = walker.nextNode();
    }
    return out.slice(0, MAX_TEXT_SAMPLES);
  }

  function auditContrast(root) {
    const findings = [];
    const samples = collectTextElements(root);
    for (const el of samples) {
      const style = getComputedStyle(el);
      const fg = parseColor(style.color);
      if (!fg) continue;
      const bg = effectiveBackground(el);
      const blendedFg = fg.a < 1 ? blend(fg, bg) : fg;
      const ratio = contrastRatio(blendedFg, bg);
      const large = isLargeText(style);
      const min = large ? AA_LARGE : AA_NORMAL;
      const text = (el.textContent || "").trim().slice(0, 80);
      if (ratio < FAIL_HARD) {
        findings.push({
          type: "contrast",
          severity: "P0",
          ratio: Math.round(ratio * 100) / 100,
          minimum: min,
          largeText: large,
          selector: cssPath(el),
          sample: text,
        });
      } else if (ratio < min) {
        findings.push({
          type: "contrast",
          severity: "P1",
          ratio: Math.round(ratio * 100) / 100,
          minimum: min,
          largeText: large,
          selector: cssPath(el),
          sample: text,
        });
      }
    }
    return findings;
  }

  function auditOverflow(root) {
    const docEl = document.documentElement;
    const findings = [];
    if (docEl.scrollWidth > docEl.clientWidth + 1) {
      findings.push({
        type: "overflow-x",
        severity: "P0",
        scrollWidth: docEl.scrollWidth,
        clientWidth: docEl.clientWidth,
        selector: "html",
      });
    }
    if (root && root !== docEl && root.scrollWidth > root.clientWidth + 1) {
      findings.push({
        type: "overflow-x",
        severity: "P1",
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        selector: cssPath(root),
      });
    }
    return findings;
  }

  function auditImages(root) {
    const findings = [];
    const images = root.querySelectorAll("img");
    for (const img of images) {
      if (!isVisible(img)) continue;
      const broken =
        img.complete && (img.naturalWidth === 0 || img.naturalHeight === 0);
      if (broken) {
        findings.push({
          type: "broken-image",
          severity: "P1",
          selector: cssPath(img),
          src: img.currentSrc || img.src || "",
          alt: img.alt || "",
        });
      }
    }
    return findings;
  }

  function run(options) {
    const opts = options || {};
    const root =
      (opts.rootSelector && document.querySelector(opts.rootSelector)) ||
      document.querySelector("main, [role='main'], #__next, #app, #root") ||
      document.body;

    const contrast = auditContrast(root);
    const overflow = auditOverflow(root);
    const images = auditImages(document);

    const findings = contrast.concat(overflow, images);
    const counts = { P0: 0, P1: 0, P2: 0 };
    for (const f of findings) {
      if (counts[f.severity] !== undefined) counts[f.severity] += 1;
    }

    return {
      ok: counts.P0 === 0,
      url: location.href,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      rootSelector: cssPath(root),
      counts,
      findings,
      meta: {
        sampledTextNodes: Math.min(MAX_TEXT_SAMPLES, collectTextElements(root).length),
        thresholds: { aaNormal: AA_NORMAL, aaLarge: AA_LARGE, failHard: FAIL_HARD },
      },
    };
  }

  global.__uiAcceptanceAudit = run;
  return run;
})(typeof window !== "undefined" ? window : globalThis);
