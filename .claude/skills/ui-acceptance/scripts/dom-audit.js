/**
 * Browser-injectable DOM / computed-style audit for /ui-acceptance.
 *
 * Playwright (working):
 *   await page.addScriptTag({ path: '…/ui-acceptance/scripts/dom-audit.js' });
 *   const result = await page.evaluate(() => window.__uiAcceptanceAudit());
 *
 * Playwright (inline, no path):
 *   const src = fs.readFileSync(pathToThisFile, 'utf8');
 *   const result = await page.evaluate(async (code) => {
 *     (0, eval)(code);
 *     return window.__uiAcceptanceAudit();
 *   }, src);
 *
 * agent-browser:
 *   agent-browser eval "$(cat …/dom-audit.js); window.__uiAcceptanceAudit()"
 *   # or: inject via eval of the file, then a second eval: window.__uiAcceptanceAudit()
 *
 * Returns a plain JSON-serializable object. Safe to re-run per theme/viewport.
 */
(function uiAcceptanceDomAudit(global) {
  const AA_NORMAL = 4.5;
  const AA_LARGE = 3.0;
  const FAIL_HARD = 3.0;
  const MAX_TEXT_SAMPLES = 80;
  const OFFSCREEN_MARGIN = 50;

  /** @type {{ input: string, reason: string, selector?: string }[]} */
  const unparsedColors = [];
  /** @type {object[]} */
  const uncertainFindings = [];

  let colorCanvas = null;
  let colorCtx = null;

  function getColorScratch() {
    if (!colorCanvas) {
      colorCanvas = document.createElement("canvas");
      colorCanvas.width = 1;
      colorCanvas.height = 1;
      colorCtx = colorCanvas.getContext("2d", { willReadFrequently: true });
    }
    return { canvas: colorCanvas, ctx: colorCtx };
  }

  /**
   * Resolve any CSS color the browser understands (hex, rgb, oklch, color-mix, …)
   * by painting a 1×1 pixel and reading getImageData. Never relies on fillStyle
   * serialization (opaque colors become #rrggbb and break rgb() regexes).
   */
  function parseColor(input, meta) {
    if (input == null) return null;
    const raw = String(input).trim();
    if (!raw || raw === "transparent") return null;

    const { ctx, canvas } = getColorScratch();
    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "rgba(0,0,0,0)";
      ctx.fillStyle = raw;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      // If fillStyle was rejected, canvas often stays fully transparent after clear.
      // Re-check: paint known opaque then try again? Prefer comparing fillStyle round-trip.
      const applied = String(ctx.fillStyle);
      if (applied === "rgba(0, 0, 0, 0)" && !/^transparent$/i.test(raw) && raw !== "rgba(0,0,0,0)") {
        // Browser may have rejected the color; treat as unparsed unless input was transparent-ish.
        if (!/^rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/i.test(raw)) {
          unparsedColors.push({
            input: raw.slice(0, 120),
            reason: "fillStyle-rejected",
            selector: meta && meta.selector,
          });
          return null;
        }
      }
      return {
        r: data[0],
        g: data[1],
        b: data[2],
        a: data[3] / 255,
      };
    } catch (err) {
      unparsedColors.push({
        input: raw.slice(0, 120),
        reason: (err && err.message) || "parse-error",
        selector: meta && meta.selector,
      });
      return null;
    } finally {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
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

  function applyOpacity(color, opacity) {
    return {
      r: color.r,
      g: color.g,
      b: color.b,
      a: color.a * opacity,
    };
  }

  /** Multiply computed opacity from el up through ancestors (child style alone misses parent fade). */
  function cumulativeOpacity(el) {
    let opacity = 1;
    let node = el;
    while (node && node.nodeType === 1) {
      const o = Number(getComputedStyle(node).opacity);
      if (!Number.isNaN(o)) opacity *= o;
      if (opacity < 0.01) return opacity;
      node = node.parentElement;
    }
    return opacity;
  }

  function hasNonNoneBackgroundImage(style) {
    const bi = style.backgroundImage;
    return Boolean(bi && bi !== "none");
  }

  /**
   * Walk ancestors for opaque backgroundColor. If any ancestor uses background-image
   * (gradient/image) before a solid color is found, return { uncertain: true }.
   */
  function resolveBackground(el) {
    let node = el;
    while (node && node.nodeType === 1) {
      const style = getComputedStyle(node);
      if (hasNonNoneBackgroundImage(style)) {
        return {
          uncertain: true,
          reason: "background-image",
          selector: cssPath(node),
          backgroundImage: String(style.backgroundImage).slice(0, 160),
        };
      }
      const bg = parseColor(style.backgroundColor, { selector: cssPath(node) });
      if (bg && bg.a > 0.01) {
        if (bg.a >= 0.99) return { color: { r: bg.r, g: bg.g, b: bg.b, a: 1 } };
        const parent = resolveBackground(node.parentElement);
        if (parent.uncertain) return parent;
        const parentColor = parent.color || { r: 255, g: 255, b: 255, a: 1 };
        return { color: blend(bg, parentColor) };
      }
      if (node === document.documentElement) break;
      node = node.parentElement;
    }
    return { color: { r: 255, g: 255, b: 255, a: 1 } };
  }

  function isLargeText(style) {
    const fontSizePx = parseFloat(style.fontSize) || 0;
    const weight = parseInt(style.fontWeight, 10) || 400;
    const bold = weight >= 700;
    return fontSizePx >= 24 || (bold && fontSizePx >= 18.66);
  }

  function isVisuallyHiddenByClip(style) {
    const clipPath = style.clipPath || style.webkitClipPath || "";
    if (/inset\(\s*50%\s*\)/i.test(clipPath)) return true;
    // Legacy clip: rect(0, 0, 0, 0) / rect(1px, 1px, 1px, 1px) used by .sr-only
    const clip = style.clip;
    if (clip && clip !== "auto" && /^rect\(/i.test(clip)) {
      const nums = clip.match(/-?[\d.]+/g);
      if (nums && nums.length >= 4) {
        const top = parseFloat(nums[0]);
        const right = parseFloat(nums[1]);
        const bottom = parseFloat(nums[2]);
        const left = parseFloat(nums[3]);
        if (bottom - top <= 1 && right - left <= 1) return true;
      }
    }
    return false;
  }

  function isOffscreen(rect) {
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    return (
      rect.bottom < -OFFSCREEN_MARGIN ||
      rect.right < -OFFSCREEN_MARGIN ||
      rect.top > vh + OFFSCREEN_MARGIN ||
      rect.left > vw + OFFSCREEN_MARGIN
    );
  }

  function isDisabledControl(el) {
    if (el.disabled === true) return true;
    if (el.getAttribute && el.getAttribute("aria-disabled") === "true") return true;
    if (el.closest && el.closest("[disabled], [aria-disabled='true']")) return true;
    return false;
  }

  function isAriaHidden(el) {
    let node = el;
    while (node && node.nodeType === 1) {
      if (node.getAttribute && node.getAttribute("aria-hidden") === "true") return true;
      node = node.parentElement;
    }
    return false;
  }

  function isContrastCandidate(el) {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    if (cumulativeOpacity(el) < 0.05) return false;
    if (isVisuallyHiddenByClip(style)) return false;
    if (isAriaHidden(el)) return false;
    if (isDisabledControl(el)) return false;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    // Tiny sr-only boxes (often 1×1)
    if (rect.width <= 1 && rect.height <= 1) return false;
    if (isOffscreen(rect)) return false;

    return true;
  }

  function cssPath(el) {
    if (!el || el.nodeType !== 1) return "unknown";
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
    // Walk more than MAX so we can filter; still bound work.
    const walkCap = MAX_TEXT_SAMPLES * 8;
    let walked = 0;
    while (node && out.length < MAX_TEXT_SAMPLES && walked < walkCap) {
      walked += 1;
      if (node.childNodes.length) {
        const hasDirectText = Array.from(node.childNodes).some(
          (n) => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0,
        );
        if (hasDirectText && isContrastCandidate(node)) out.push(node);
      }
      node = walker.nextNode();
    }
    return { samples: out, truncated: Boolean(node) && out.length >= MAX_TEXT_SAMPLES };
  }

  function auditContrast(root) {
    const findings = [];
    const { samples, truncated } = collectTextElements(root);
    for (const el of samples) {
      const style = getComputedStyle(el);
      const selector = cssPath(el);
      const fgRaw = parseColor(style.color, { selector });
      if (!fgRaw) continue;

      const opacity = cumulativeOpacity(el);
      const fg = applyOpacity(fgRaw, opacity);

      const bgResult = resolveBackground(el);
      if (bgResult.uncertain) {
        uncertainFindings.push({
          type: "contrast-uncertain",
          severity: "uncertain",
          reason: bgResult.reason,
          selector,
          backgroundImage: bgResult.backgroundImage,
          sample: (el.textContent || "").trim().slice(0, 80),
        });
        continue;
      }

      const bg = bgResult.color;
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
          cumulativeOpacity: Math.round(opacity * 1000) / 1000,
          selector,
          sample: text,
        });
      } else if (ratio < min) {
        findings.push({
          type: "contrast",
          severity: "P1",
          ratio: Math.round(ratio * 100) / 100,
          minimum: min,
          largeText: large,
          cumulativeOpacity: Math.round(opacity * 1000) / 1000,
          selector,
          sample: text,
        });
      }
    }
    return { findings, sampledTextNodes: samples.length, truncated };
  }

  function isIntentionalHorizontalScroll(el) {
    if (!el || el.nodeType !== 1) return false;
    const style = getComputedStyle(el);
    const ox = style.overflowX;
    return ox === "auto" || ox === "scroll";
  }

  function auditOverflow(root) {
    const docEl = document.documentElement;
    const body = document.body;
    const findings = [];

    // Document-level unexpected horizontal overflow → P0 (blocks layout / interaction)
    const docOverflows = docEl.scrollWidth > docEl.clientWidth + 1;
    if (docOverflows) {
      const intentional =
        isIntentionalHorizontalScroll(docEl) || isIntentionalHorizontalScroll(body);
      if (!intentional) {
        findings.push({
          type: "overflow-x",
          severity: "P0",
          scrollWidth: docEl.scrollWidth,
          clientWidth: docEl.clientWidth,
          selector: "html",
        });
      }
    }

    // Named root container overflow (not intentional scrollport) → P1
    if (root && root !== docEl && root.scrollWidth > root.clientWidth + 1) {
      if (!isIntentionalHorizontalScroll(root)) {
        findings.push({
          type: "overflow-x",
          severity: "P1",
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          selector: cssPath(root),
        });
      }
    }
    return findings;
  }

  function auditImages(root) {
    const findings = [];
    const images = (root || document).querySelectorAll("img");
    for (const img of images) {
      if (!isContrastCandidate(img)) continue;
      const broken = img.complete && (img.naturalWidth === 0 || img.naturalHeight === 0);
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
    unparsedColors.length = 0;
    uncertainFindings.length = 0;

    const opts = options || {};
    const root =
      (opts.rootSelector && document.querySelector(opts.rootSelector)) ||
      document.querySelector("main, [role='main'], #__next, #app, #root") ||
      document.body;

    const contrast = auditContrast(root);
    const overflow = auditOverflow(root);
    const images = auditImages(document);

    const findings = contrast.findings.concat(overflow, images);
    const counts = { P0: 0, P1: 0, P2: 0, uncertain: 0 };
    for (const f of findings) {
      if (counts[f.severity] !== undefined) counts[f.severity] += 1;
    }
    for (const u of uncertainFindings) {
      counts.uncertain += 1;
      findings.push(u);
    }

    return {
      ok: counts.P0 === 0 && unparsedColors.length === 0,
      url: location.href,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      rootSelector: cssPath(root),
      counts,
      findings,
      meta: {
        sampledTextNodes: contrast.sampledTextNodes,
        maxTextSamples: MAX_TEXT_SAMPLES,
        truncated: contrast.truncated,
        unparsedColors: unparsedColors.slice(),
        uncertainCount: uncertainFindings.length,
        thresholds: { aaNormal: AA_NORMAL, aaLarge: AA_LARGE, failHard: FAIL_HARD },
      },
    };
  }

  global.__uiAcceptanceAudit = run;
  return typeof module !== "undefined" && module.exports ? run : undefined;
})(typeof window !== "undefined" ? window : globalThis);
