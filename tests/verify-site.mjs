/**
 * HEAVENLY — Tactical Combat Dossier · runtime & layout verifier
 * ---------------------------------------------------------------
 * Drives the site in headless Chromium and asserts the things a human would
 * otherwise check by eye: the 3D field actually paints and animates, the spacing
 * sandbox reacts to pointer input and keeps Heavenly's lock, the Discord copy
 * button works, cross-links resolve, and the layout holds at desktop and mobile.
 *
 * Requires a Chromium binary and playwright-core (see docs in the PR / README).
 *   CHROME_PATH=/path/to/chrome node tests/verify-site.mjs
 *   BASE_URL=http://127.0.0.1:8000/ node tests/verify-site.mjs
 */
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://127.0.0.1:8000/";
const EXEC = process.env.CHROME_PATH || undefined;
const SHOTS = process.env.SHOT_DIR || "artifacts/screenshots";

const ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--force-color-profile=srgb",
  "--force-device-scale-factor=1",
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--in-process-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--mute-audio",
];

const results = [];
function check(name, cond, detail = "") {
  results.push({ ok: !!cond, name, detail: detail ? String(detail) : "" });
}

fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: EXEC, args: ARGS, headless: true });

/**
 * Average of a cluster of pixels of one colour, in canvas pixel space.
 * Canvas 2D surfaces can be sampled with drawImage; WebGL ones cannot (they taint).
 */
const PROBE_DOTS = () => {
  const c = document.getElementById("duelCanvas");
  const cv = document.createElement("canvas");
  cv.width = c.width;
  cv.height = c.height;
  const cx = cv.getContext("2d");
  cx.drawImage(c, 0, 0);
  const d = cx.getImageData(0, 0, cv.width, cv.height).data;
  let rx = 0, ry = 0, rn = 0, gx = 0, gy = 0, gn = 0;
  for (let y = 0; y < cv.height; y++) {
    for (let x = 0; x < cv.width; x++) {
      const i = (y * cv.width + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      // Heavenly: saturated crimson core. Challenger (#94a3b8): neutral slate.
      if (r > 180 && g < 90 && b < 90) { rx += x; ry += y; rn++; }
      if (Math.abs(r - 148) < 22 && Math.abs(g - 163) < 22 && Math.abs(b - 184) < 22) { gx += x; gy += y; gn++; }
    }
  }
  return {
    W: c.width,
    H: c.height,
    heavenly: rn ? { x: rx / rn, y: ry / rn } : null,
    challenger: gn ? { x: gx / gn, y: gy / gn } : null,
  };
};

async function audit(viewport, label, opts = {}) {
  const { reducedMotion = false, js = true } = opts;
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: viewport.width < 500,
    isMobile: viewport.width < 500,
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
    javaScriptEnabled: js,
  });
  const page = await ctx.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("requestfailed", (r) => failedRequests.push(r.url()));
  page.on("console", (m) => {
    // Google Fonts is progressive enhancement and is unreachable in offline/sandboxed
    // runs. The font stack falls back to the system sans/mono, so this single external
    // stylesheet is the one tolerated network error. Everything local must be clean.
    if (m.type() === "error" && !/ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_CLOSED|ERR_INTERNET_DISCONNECTED|fonts\.(googleapis|gstatic)/i.test(m.text())) {
      consoleErrors.push(m.text());
    }
  });

  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForTimeout(reducedMotion ? 800 : 1600);
  const tag = `${label} ${viewport.width}x${viewport.height}${reducedMotion ? " (reduced-motion)" : ""}${js ? "" : " (no-js)"}`;

  if (js) {
    check(`${tag} · zero uncaught page errors`, pageErrors.length === 0, pageErrors.join(" | "));
    check(`${tag} · zero console errors (local assets clean)`, consoleErrors.length === 0, consoleErrors.join(" | "));
    check(
      `${tag} · no local request failed`,
      failedRequests.every((u) => !u.startsWith(new URL(BASE).origin)),
      failedRequests.join(" | ")
    );

    const res = await page.evaluate(() =>
      performance.getEntriesByType("resource").map((r) => r.name)
    );
    check(
      `${tag} · Three.js served from local vendor build`,
      res.some((u) => u.includes("/vendor/three.module.min.js")) && !res.some((u) => u.includes("jsdelivr")),
      res.filter((u) => /three/.test(u)).join(",")
    );

    const gl = await page.evaluate(() => {
      const c = document.getElementById("vectorCanvas");
      if (!c) return { exists: false };
      const g = c.getContext("webgl2") || c.getContext("webgl");
      return { exists: true, lost: g ? g.isContextLost() : "no-ctx", w: c.width, h: c.height };
    });
    check(`${tag} · vector canvas present & context alive`, gl.exists && gl.lost === false, JSON.stringify(gl));

    // 3D scene: a composited screenshot of the WebGL layer is the only honest read.
    const shotA = await page.locator("#vectorCanvas").screenshot({ type: "png" });
    const decoded = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const cv = document.createElement("canvas");
      cv.width = img.width;
      cv.height = img.height;
      const cx = cv.getContext("2d");
      cx.drawImage(img, 0, 0);
      const px = cx.getImageData(0, 0, cv.width, cv.height).data;
      let crimson = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] > px[i + 1] + 6 && px[i] > px[i + 2] + 6) crimson++;
      }
      return crimson;
    }, shotA.toString("base64"));
    check(`${tag} · 3D wave field paints crimson geometry`, decoded > 200, `crimson px=${decoded}`);
    if (!reducedMotion) {
      await page.waitForTimeout(900);
      const shotB = await page.locator("#vectorCanvas").screenshot({ type: "png" });
      check(`${tag} · 3D scene animates`, !shotA.equals(shotB));
    }

    // Duel canvas geometry vs. the readout the page prints.
    const geo = await page.evaluate(() => {
      const c = document.getElementById("duelCanvas");
      const box = c.getBoundingClientRect();
      return { cssW: box.width, cssH: box.height, pxW: c.width, pxH: c.height };
    });
    check(`${tag} · duel canvas is DPR-crisp`, geo.pxW === Math.round(geo.cssW), `bitmap ${geo.pxW} vs css ${geo.cssW}`);
    check(`${tag} · duel canvas not stretched`, geo.pxW <= geo.cssW + 1, JSON.stringify(geo));

    const box = await page.locator("#duelCanvas").boundingBox();
    const dists = [];
    const captions = new Set();
    for (const fx of [0.1, 0.35, 0.65, 0.9]) {
      await page.mouse.move(box.x + box.width * fx, box.y + box.height * 0.5, { steps: 10 });
      await page.waitForTimeout(900);
      // Let the bot settle, then measure BOTH the printed number and the drawn dots.
      const probe = await page.evaluate(PROBE_DOTS);
      const tempo = await page.locator("#tempoReadout").textContent();
      const caption = await page.locator("#simCaption").textContent();
      captions.add(caption.trim());
      const printed = Number(/SPACING: (\d+)u/.exec(tempo)?.[1]);
      const drawn =
        probe.heavenly && probe.challenger
          ? Math.hypot(probe.heavenly.x - probe.challenger.x, probe.heavenly.y - probe.challenger.y)
          : NaN;
      dists.push({ fx, printed, drawn: +drawn.toFixed(1) });
      // The readout must describe the drawn scene (within the bot's live drift).
      check(
        `${tag} · readout matches drawn geometry @${fx}`,
        Number.isFinite(printed) && Number.isFinite(drawn) && Math.abs(printed - drawn) <= 14,
        `printed=${printed} drawn=${drawn}`
      );
    }
    check(
      `${tag} · Heavenly never collapses the spacing`,
      dists.every((d) => d.drawn > 45),
      JSON.stringify(dists)
    );
    check(`${tag} · caption narrates the exchange`, captions.size >= 1, [...captions].join(" || "));

    // Discord copy.
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(BASE).origin });
    await page.locator("#copyDiscordBtn").click();
    await page.waitForTimeout(200);
    check(`${tag} · copy button confirms`, /Copied/.test(await page.locator("#copyDiscordBtn").textContent()));
    let clip = "unreadable";
    try {
      clip = await page.evaluate(() => navigator.clipboard.readText());
    } catch {
      clip = "unreadable";
    }
    check(`${tag} · clipboard holds the handle`, clip === "itz_crime_9", clip);
    await page.waitForTimeout(1500);
    check(`${tag} · copy button resets`, (await page.locator("#copyDiscordBtn").textContent()) === "Copy");

    // Cross-links.
    const links = await page.evaluate(() =>
      [...document.querySelectorAll("[data-xlink]")].map((a) => [a.getAttribute("data-xlink"), a.getAttribute("href")])
    );
    const want = {
      thatminecraft: "https://kbugga230209-png.github.io/Heavenly-/",
      heavenly: "https://kbugga230209-png.github.io/Heaven/",
      hub: "https://kbugga230209-png.github.io/API/",
      maxxing: "https://kbugga230209-png.github.io/maxxing/",
      aioutfit: "https://kbugga230209-png.github.io/AiOutfit/",
      legagme: "https://kbugga230209-png.github.io/LegaGMe/",
    };
    check(
      `${tag} · every cross-link resolved (no '#' placeholders)`,
      links.length === 6 && links.every(([k, h]) => h && h !== "#" && h === want[k]),
      JSON.stringify(links)
    );
  } else {
    const text = await page.locator("body").textContent();
    check(
      `${tag} · dossier copy readable without JS`,
      /Pressure/.test(text) && /Control/.test(text) && /Fluid Adaptation/.test(text) && /itz_crime_9/.test(text)
    );
    const hidden = await page.evaluate(() =>
      ["vectorCanvas", "duelCanvas", "simCaption"].map((id) => {
        const el = document.getElementById(id);
        return el ? getComputedStyle(el).display : "absent";
      })
    );
    check(`${tag} · unpaintable canvases hidden`, hidden.every((d) => d === "none" || d === "absent"), JSON.stringify(hidden));
    check(`${tag} · static fallback shown`, (await page.locator(".sim-fallback").boundingBox()) !== null);
  }

  // Layout geometry.
  const layout = await page.evaluate(() => {
    const box = (s) => {
      const e = document.querySelector(s);
      const b = e.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), l: Math.round(b.left), r: Math.round(b.right) };
    };
    const docW = document.documentElement.clientWidth;
    return {
      docW,
      scrollW: document.documentElement.scrollWidth,
      dossier: box(".dossier"),
      pillars: [...document.querySelectorAll(".pillar-card")].map((e) => {
        const b = e.getBoundingClientRect();
        return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width) };
      }),
      ids: [...document.querySelectorAll(".id-cell")].map((e) => {
        const b = e.getBoundingClientRect();
        return { x: Math.round(b.x), y: Math.round(b.y) };
      }),
      overflowers: [...document.querySelectorAll("body *")]
        .filter((e) => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && (b.right > docW + 1 || b.left < -1);
        })
        .slice(0, 8)
        .map((e) => `${e.tagName.toLowerCase()}.${e.className}`),
    };
  });

  check(`${tag} · no horizontal scrollbar`, layout.scrollW <= layout.docW + 1, `scrollW=${layout.scrollW} docW=${layout.docW}`);
  check(`${tag} · nothing overflows the viewport`, layout.overflowers.length === 0, layout.overflowers.join(","));
  check(`${tag} · dossier fits on screen`, layout.dossier.l >= -1 && layout.dossier.r <= layout.docW + 1, JSON.stringify(layout.dossier));

  const threeUp = viewport.width > 780;
  if (threeUp) {
    const ys = new Set(layout.pillars.map((p) => p.y));
    check(`${tag} · pillars form 3 columns`, layout.pillars.length === 3 && ys.size === 1, JSON.stringify(layout.pillars));
    const sorted = [...layout.pillars].sort((a, b) => a.x - b.x);
    let overlap = false;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].x < sorted[i - 1].x + sorted[i - 1].w - 1) overlap = true;
    }
    check(`${tag} · pillar columns never overlap`, !overlap, JSON.stringify(sorted.map((p) => [p.x, p.w])));
    check(`${tag} · identity row is 3 columns`, new Set(layout.ids.map((i) => i.y)).size === 1, JSON.stringify(layout.ids));
    check(`${tag} · dossier horizontally centred`, Math.abs((layout.dossier.l + layout.dossier.r) / 2 - layout.docW / 2) < 2);
  } else {
    check(`${tag} · pillars stack to 1 column`, new Set(layout.pillars.map((p) => p.y)).size === 3, JSON.stringify(layout.pillars.map((p) => p.y)));
    check(`${tag} · identity cells stack to 1 column`, new Set(layout.ids.map((i) => i.y)).size === 3, JSON.stringify(layout.ids.map((i) => i.y)));
  }

  const file = `${label}-${viewport.width}x${viewport.height}${reducedMotion ? "-reduced" : ""}${js ? "" : "-nojs"}.png`;
  await page.screenshot({ path: path.join(SHOTS, file), fullPage: true });
  await ctx.close();
}

await audit({ width: 1440, height: 900 }, "desktop");     // required desktop size
await audit({ width: 390, height: 844 }, "mobile");       // required mobile size
await audit({ width: 820, height: 1180 }, "tablet");
await audit({ width: 1440, height: 900 }, "desktop", { reducedMotion: true });
await audit({ width: 390, height: 844 }, "mobile", { js: false });

// Breakpoint sweep: the 780px grid boundary and common device widths.
for (const w of [320, 360, 375, 414, 480, 560, 640, 768, 779, 780, 781, 900, 1024, 1280, 1920]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    cols: new Set([...document.querySelectorAll(".pillar-card")].map((e) => Math.round(e.getBoundingClientRect().x))).size,
  }));
  check(`${w}px · no horizontal overflow`, m.sw <= m.cw + 1, `sw=${m.sw} cw=${m.cw}`);
  check(`${w}px · ${m.cw > 780 ? "3" : "1"} pillar column(s)`, m.cols === (m.cw > 780 ? 3 : 1), `cols=${m.cols}`);
  await ctx.close();
}

await browser.close();

const failed = results.filter((r) => !r.ok);
const passed = results.filter((r) => r.ok);
for (const r of passed) console.log(`PASS  ${r.name}${r.detail ? " — " + r.detail : ""}`);
for (const r of failed) console.log(`FAIL  ${r.name}${r.detail ? " — " + r.detail : ""}`);
console.log(`\n${passed.length}/${results.length} checks passed · screenshots in ${SHOTS}/`);
process.exit(failed.length ? 1 : 0);
