/**
 * HEAVENLY — Tactical Dossier
 * 1. Three.js 3D Crimson Tactical Wave Grid in background
 * 2. Interactive Entry-Angle & Spacing Dominance Simulator (illustrating "You step forward. He steps sideways.")
 * 3. Preserved identity copy + 1-tap Discord copy + Universe cross-links
 */
import * as THREE from "three";

const reduceMotion =
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------------------------------------------ */
/* 1. Background 3D crimson wave topology                              */
/* ------------------------------------------------------------------ */
function initVectorField() {
  const bgCanvas = document.getElementById("vectorCanvas");
  if (!bgCanvas) return;

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: bgCanvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
  } catch {
    // No WebGL: drop the decorative canvas entirely rather than leaving a dead black layer.
    renderer = null;
    bgCanvas.remove();
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 6.5, 14);
  camera.lookAt(0, 0, 0);

  const planeGeo = new THREE.PlaneGeometry(36, 26, 36, 26);
  planeGeo.rotateX(-Math.PI / 2);
  const basePos = planeGeo.attributes.position.array.slice();

  const planeMat = new THREE.MeshBasicMaterial({
    color: 0xdc2626,
    wireframe: true,
    transparent: true,
    opacity: 0.16
  });
  const waveGrid = new THREE.Mesh(planeGeo, planeMat);
  waveGrid.position.y = -2.5;
  // Slow drift keeps the topology alive without pulling focus from the dossier.
  waveGrid.rotation.z = 0;
  scene.add(waveGrid);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function animateBg(now) {
    const t = now * 0.0012;
    const arr = planeGeo.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      const x = basePos[i];
      const z = basePos[i + 2];
      arr[i + 1] = Math.sin(x * 0.35 + t) * 0.45 + Math.cos(z * 0.4 + t * 0.9) * 0.35;
    }
    planeGeo.attributes.position.needsUpdate = true;

    // Reduced motion keeps the same static silhouette, just no per-frame travel.
    if (!reduceMotion) {
      waveGrid.rotation.z = Math.sin(t * 0.18) * 0.03;
      camera.position.x = Math.sin(t * 0.12) * 1.1;
      camera.lookAt(0, -0.6, 0);
    }

    renderer.render(scene, camera);
    requestAnimationFrame(animateBg);
  }
  requestAnimationFrame(animateBg);
}

/* ------------------------------------------------------------------ */
/* 2. Tactical Entry & Spacing Simulator                               */
/* ------------------------------------------------------------------ */
function initSpacingSim() {
  const duelCanvas = document.getElementById("duelCanvas");
  if (!duelCanvas) return;

  const dCtx = duelCanvas.getContext("2d");
  const simCaption = document.getElementById("simCaption");
  const tempoReadout = document.getElementById("tempoReadout");
  const simIdleCaption = simCaption ? simCaption.textContent : "";
  const simIdleTempo = tempoReadout ? tempoReadout.textContent : "";

  const SPACING_U = 132;

  // State is derived from the canvas size, never from one-shot constants, so the
  // arena stays correct across resizes and orientation changes.
  const challenger = { x: 0, y: 0 };
  const heavenlyBot = { x: 0, y: 0 };
  let targetPtr = { x: 0, y: 0 };

  const PAD = 22;

  // The nominal lock is 132u, but a short arena cannot hold a ring that wide.
  // Derive it from the box so the ring ALWAYS fits, making the spacing claim the
  // page prints literally true at every canvas size.
  function lockRadius(W, H) {
    return Math.min(SPACING_U, W * 0.42, Math.max(12, H / 2 - PAD));
  }

  // Keep the challenger inside the region where a full lock ring still fits.
  function clampToRingBox(x, y, W, H, r) {
    const lo = PAD + r;
    const hiX = W - PAD - r;
    const hiY = H - PAD - r;
    return {
      x: hiX > lo ? Math.max(lo, Math.min(hiX, x)) : W / 2,
      y: hiY > lo ? Math.max(lo, Math.min(hiY, y)) : H / 2
    };
  }

  function centre() {
    const W = duelCanvas.width;
    const H = duelCanvas.height;
    const r = lockRadius(W, H);
    challenger.x = Math.max(PAD + r, W * 0.3);
    challenger.y = H * 0.5;
    heavenlyBot.x = challenger.x + r;
    heavenlyBot.y = challenger.y;
    targetPtr = { x: challenger.x, y: challenger.y };
  }

  function resizeDuel() {
    const rect = duelCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Never force a minimum wider than the panel — that stretched the canvas bitmap
    // past its CSS box on narrow phones and blurred the arena.
    const cssW = Math.max(1, Math.floor(rect.width));
    const cssH = 210;

    const prevW = duelCanvas.width;
    duelCanvas.width = Math.floor(cssW * dpr);
    duelCanvas.height = Math.floor(cssH * dpr);
    duelCanvas.style.height = `${cssH}px`;

    if (!prevW) {
      centre();
    } else {
      // Keep relative positions when the panel changes width.
      const ratio = duelCanvas.width / prevW;
      challenger.x *= ratio;
      heavenlyBot.x *= ratio;
      targetPtr.x *= ratio;
    }
  }

  // Pointer coordinates are stored in canvas pixels (device pixels).
  duelCanvas.addEventListener("pointermove", (e) => {
    const r = duelCanvas.getBoundingClientRect();
    const scale = duelCanvas.width / r.width;
    targetPtr.x = Math.max(24, Math.min(duelCanvas.width - 24, (e.clientX - r.left) * scale));
    targetPtr.y = Math.max(24, Math.min(duelCanvas.height - 24, (e.clientY - r.top) * scale));
  });

  let idleTimer = null;
  duelCanvas.addEventListener("pointerleave", () => {
    // Drift back to the neutral readout instead of freezing on the last hover state.
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (simCaption) simCaption.textContent = simIdleCaption;
      if (tempoReadout) tempoReadout.textContent = simIdleTempo;
    }, 2200);
  });

  function stepDuel(now) {
    const W = duelCanvas.width;
    const H = duelCanvas.height;
    const pad = PAD;
    const lockR = lockRadius(W, H);

    challenger.x += (targetPtr.x - challenger.x) * 0.16;
    challenger.y += (targetPtr.y - challenger.y) * 0.16;
    const confined = clampToRingBox(challenger.x, challenger.y, W, H, lockR);
    challenger.x = confined.x;
    challenger.y = confined.y;

    // Heavenly maintains off-axis spacing: he flanks around the challenger's
    // sightline instead of meeting the entry head-on. "You step forward. He
    // steps sideways."
    const dx = heavenlyBot.x - challenger.x;
    const dy = heavenlyBot.y - challenger.y;
    const baseAngle = Math.atan2(dy, dx) + 0.42 * Math.sin(now * 0.0022);
    const idealX = challenger.x + Math.cos(baseAngle) * lockR;
    const idealY = challenger.y + Math.sin(baseAngle) * lockR;

    // Find the in-bounds station on the spacing ring that stays closest to the
    // preferred flank angle. This searches the FULL circle: when the challenger
    // drives into a wall the ideal flank point falls outside the arena, and only
    // the opposite side of the ring remains legal. Clamping x/y instead would pin
    // Heavenly to that wall and destroy the spacing lock he exists to demonstrate.
    let goalX = idealX;
    let goalY = idealY;
    let held = lockR;
    if (idealX < pad || idealX > W - pad || idealY < pad || idealY > H - pad) {
      outer: for (let scale = 1; scale >= 0.4; scale -= 0.12) {
        const r = lockR * scale;
        let bestAngleErr = Infinity;
        let bestX = null;
        let bestY = null;
        for (let i = 0; i < 96; i++) {
          const a = (i / 96) * Math.PI * 2;
          const cx = challenger.x + Math.cos(a) * r;
          const cy = challenger.y + Math.sin(a) * r;
          if (cx < pad || cx > W - pad || cy < pad || cy > H - pad) continue;
          // shortest angular distance from the preferred flank bearing
          let d = Math.abs(((a - baseAngle + Math.PI) % (Math.PI * 2)) - Math.PI);
          if (d > Math.PI) d = Math.PI * 2 - d;
          if (d < bestAngleErr) {
            bestAngleErr = d;
            bestX = cx;
            bestY = cy;
          }
        }
        if (bestX !== null) {
          goalX = bestX;
          goalY = bestY;
          held = r;
          break outer;
        }
      }
    }

    goalX = Math.max(pad, Math.min(W - pad, goalX));
    goalY = Math.max(pad, Math.min(H - pad, goalY));

    heavenlyBot.x += (goalX - heavenlyBot.x) * 0.14;
    heavenlyBot.y += (goalY - heavenlyBot.y) * 0.14;

    const actualDist = Math.hypot(heavenlyBot.x - challenger.x, heavenlyBot.y - challenger.y);
    if (tempoReadout) {
      tempoReadout.textContent = `SPACING: ${Math.round(actualDist)}u · ANGLE LOCK`;
    }

    if (simCaption) {
      simCaption.textContent =
        actualDist < held * 0.8
          ? "Over-extension punished — Heavenly pivoted off-axis before your forward step finished."
          : `Entry vector monitored — Heavenly holds optimal ${Math.round(held)}u counter-strafe spacing.`;
    }

    // Render tactical radar arena
    dCtx.clearRect(0, 0, W, H);
    dCtx.strokeStyle = "rgba(255,255,255,0.05)";
    for (let gx = 0; gx < W; gx += 32) {
      dCtx.beginPath();
      dCtx.moveTo(gx, 0);
      dCtx.lineTo(gx, H);
      dCtx.stroke();
    }
    for (let gy = 0; gy < H; gy += 32) {
      dCtx.beginPath();
      dCtx.moveTo(0, gy);
      dCtx.lineTo(W, gy);
      dCtx.stroke();
    }

    // Spacing ring around Heavenly
    dCtx.strokeStyle = "rgba(220, 38, 38, 0.28)";
    dCtx.setLineDash([5, 5]);
    dCtx.beginPath();
    dCtx.arc(heavenlyBot.x, heavenlyBot.y, held, 0, Math.PI * 2);
    dCtx.stroke();
    dCtx.setLineDash([]);

    // Sightline vector
    dCtx.strokeStyle = "rgba(248, 113, 113, 0.55)";
    dCtx.beginPath();
    dCtx.moveTo(challenger.x, challenger.y);
    dCtx.lineTo(heavenlyBot.x, heavenlyBot.y);
    dCtx.stroke();

    // Challenger node
    dCtx.fillStyle = "#94a3b8";
    dCtx.beginPath();
    dCtx.arc(challenger.x, challenger.y, 7, 0, Math.PI * 2);
    dCtx.fill();

    // Heavenly node
    dCtx.fillStyle = "#dc2626";
    dCtx.shadowColor = "#dc2626";
    dCtx.shadowBlur = 14;
    dCtx.beginPath();
    dCtx.arc(heavenlyBot.x, heavenlyBot.y, 8.5, 0, Math.PI * 2);
    dCtx.fill();
    dCtx.shadowBlur = 0;

    // Labels last, after the arcs, so the shadow never bleeds over them.
    dCtx.fillStyle = "rgba(255,255,255,0.65)";
    dCtx.font = "11px monospace";
    dCtx.fillText("YOU", challenger.x - 11, challenger.y - 12);
    dCtx.fillStyle = "#fca5a5";
    dCtx.fillText("HEAVENLY", heavenlyBot.x - 28, heavenlyBot.y - 13);

    requestAnimationFrame(stepDuel);
  }

  resizeDuel();
  window.addEventListener("resize", resizeDuel);
  if ("ResizeObserver" in window) {
    new ResizeObserver(resizeDuel).observe(duelCanvas);
  }
  requestAnimationFrame(stepDuel);
}

/* ------------------------------------------------------------------ */
/* 3. Copy Discord & cross-links                                       */
/* ------------------------------------------------------------------ */
function initCopyButton() {
  const copyBtn = document.getElementById("copyDiscordBtn");
  if (!copyBtn) return;
  let reset = null;

  copyBtn.addEventListener("click", async () => {
    const val = copyBtn.getAttribute("data-copy");
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      // Clipboard API is gated to secure contexts / permissions — fall back instead of lying.
      const ta = document.createElement("textarea");
      ta.value = val;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      document.body.removeChild(ta);
    }
    copyBtn.textContent = copied ? "Copied ✓" : val;
    clearTimeout(reset);
    reset = setTimeout(() => {
      copyBtn.textContent = "Copy";
    }, 1400);
  });
}

function initLinks() {
  const REPOS = {
    heavenly: "Heaven",
    "heavenly-site": "Heavenly-site",
    thatminecraft: "Heavenly-",
    maxxing: "maxxing",
    aioutfit: "AiOutfit",
    legagme: "LegaGMe"
  };
  // True only when this page is previewed from the API modernization package folder.
  const inHub =
    window.location.pathname.includes("/modernization/packages/") &&
    window.location.pathname.includes("/files/");
  document.querySelectorAll("[data-xlink]").forEach((a) => {
    const k = a.getAttribute("data-xlink");
    if (k === "hub") {
      a.href = inHub ? "../../../../hub/index.html" : "https://kbugga230209-png.github.io/API/";
    } else if (REPOS[k]) {
      a.href = inHub
        ? `../../${REPOS[k]}/files/index.html`
        : `https://kbugga230209-png.github.io/${REPOS[k]}/`;
    }
  });
}

function boot() {
  initVectorField();
  initSpacingSim();
  initCopyButton();
  initLinks();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
