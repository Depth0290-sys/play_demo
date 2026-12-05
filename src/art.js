// art.js — procedural cut-paper & glowing neon illustrations for the Gemini 4 Neon pop-up book.
// Deterministic seeded canvases with archival paper fibres, hand-cut edges, sticker margins, and neon ink glow.
import { canvas, paperFill, cutPath, label, FONT, stampDistress } from "./paper.js";
import { stream } from "./handmade.js";

export const C = {
  ink: "#1c1917",
  cream: "#f3ebdd",
  sticker: "#fbf6ec",
  indigo: "#18233d",
  indigoDeep: "#101629",
  gold: "#e5c16c",
  // Three pull-tab colors (tactile pigment paper tones)
  cyan: "#1c9eb0",
  violet: "#6b50c4",
  coral: "#d93d6c",
  // Luminous neon glow tones
  neonCyan: "#4ef2ff",
  neonViolet: "#b18cff",
  neonMagenta: "#ff4f9e",
  neonGold: "#ffd85e",
  neonCoral: "#ff7452",
};

export const K = [C.cyan, C.violet, C.coral];
export const K_LABEL = ["3× 极速", "1M 上下文", "霓虹推理"];
export const PANEL_CODES = ["01 REPO", "02 STEM", "03 1M", "04 AGENT"];
export const PANEL_TITLES = ["代码库", "深度推导", "长文档", "工作流"];
export const NEON_BADGES = ["秒级重构", "深度求解", "百万全景", "自主编排"];
export const NEON_COLORS = [C.neonCyan, C.neonMagenta, C.neonGold, C.neonViolet];

// ------------------------------------------------------------------ helpers
function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function poly(g, pts) {
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}
function star4Path(g, cx, cy, rOuter, rInner = rOuter * 0.22) {
  for (let i = 0; i < 4; i++) {
    const a0 = (i * Math.PI) / 2 - Math.PI / 2;
    const am = a0 + Math.PI / 4;
    const a1 = a0 + Math.PI / 2;
    const x0 = cx + Math.cos(a0) * rOuter, y0 = cy + Math.sin(a0) * rOuter;
    const xm = cx + Math.cos(am) * rInner, ym = cy + Math.sin(am) * rInner;
    const x1 = cx + Math.cos(a1) * rOuter, y1 = cy + Math.sin(a1) * rOuter;
    if (i === 0) g.moveTo(x0, y0);
    g.quadraticCurveTo(xm, ym, x1, y1);
  }
  g.closePath();
}
function shadowed(g, fn, { blur = 10, dx = 4, dy = 5, a = 0.34 } = {}) {
  g.save();
  g.shadowColor = `rgba(14,10,6,${a})`;
  g.shadowBlur = blur;
  g.shadowOffsetX = dx;
  g.shadowOffsetY = dy;
  fn();
  g.restore();
}
function cutFill(g, build, color, seed = 1, { shadow = true } = {}) {
  g.beginPath();
  build(g);
  if (shadow) shadowed(g, () => { g.fillStyle = color; g.fill(); });
  else { g.fillStyle = color; g.fill(); }
  g.save();
  g.beginPath();
  build(g);
  g.clip();
  const r = stream(seed);
  for (let i = 0; i < 240; i++) {
    g.strokeStyle = r() < 0.5 ? "rgba(255,255,255,0.075)" : "rgba(0,0,0,0.055)";
    g.lineWidth = 0.8 + r();
    const x = r() * g.canvas.width, y = r() * g.canvas.height, a = r() * Math.PI, l = 6 + r() * 14;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.restore();
}
function stickerMargin(g, builders, margin, col = C.sticker) {
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = col;
  g.fillStyle = col;
  g.lineWidth = margin * 2;
  shadowed(g, () => {
    for (const b of builders) {
      g.beginPath();
      b(g);
      g.stroke();
      g.fill();
    }
  }, { blur: 6, dx: 0, dy: 2, a: 0.25 });
  g.restore();
}
function neonPath(g, build, color, lw = 5, fillAlpha = 0) {
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  g.beginPath();
  build(g);
  if (fillAlpha > 0) {
    g.fillStyle = color;
    g.globalAlpha = fillAlpha;
    g.fill();
    g.globalAlpha = 1;
  }
  g.shadowColor = color;
  g.shadowBlur = 22;
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.stroke();
  g.shadowBlur = 8;
  g.strokeStyle = "#ffffff";
  g.lineWidth = lw * 0.42;
  g.globalAlpha = 0.72;
  g.stroke();
  g.restore();
}

// ------------------------------------------------------------------ walnut tabletop
export function drawTable(size = 2048) {
  const c = canvas(size, size), g = c.getContext("2d"), r = stream(4242);
  g.fillStyle = "#523c2c";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 360; i++) {
    const y0 = r() * size, k = 1 + Math.floor(r() * 3), amp = 3 + r() * 16, ph = r() * 6.283;
    const k2 = k * 3 + 1, amp2 = amp * 0.3;
    const dark = r() < 0.62;
    g.strokeStyle = dark ? `rgba(28,18,10,${0.07 + r() * 0.16})` : `rgba(145,108,74,${0.05 + r() * 0.12})`;
    g.lineWidth = 1 + r() * (dark ? 5 : 3);
    for (const off of [-size, 0, size]) {
      g.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const y = y0 + off + Math.sin((x / size) * 6.283 * k + ph) * amp + Math.sin((x / size) * 6.283 * k2 + ph * 1.7) * amp2;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(18,10,6,${r() * 0.13})`;
    g.fillRect(r() * size, r() * size, 1 + r() * 2, 1);
  }
  return c;
}

// ------------------------------------------------------------------ cloth cover + inner cream paper
export function drawCover(w = 2048, h = 1220, withTitle = true) {
  const c = canvas(w, h), g = c.getContext("2d"), r = stream(77);
  g.fillStyle = C.indigo;
  g.fillRect(0, 0, w, h);
  // woven bookcloth texture
  for (let y = 0; y < h; y += 3) {
    g.fillStyle = `rgba(255,255,255,${0.018 + r() * 0.028})`;
    g.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.045})`;
    g.fillRect(x, 0, 1, h);
  }
  if (withTitle) {
    // Double gold foil border
    g.strokeStyle = C.gold;
    g.lineWidth = 6;
    g.strokeRect(86, 86, w - 172, h - 172);
    g.lineWidth = 2.5;
    g.strokeRect(112, 112, w - 224, h - 224);

    // Subtle glowing cyan-gold corner ornaments
    g.fillStyle = C.gold;
    for (const [cx, cy] of [[112, 112], [w - 112, 112], [112, h - 112], [w - 112, h - 112]]) {
      g.beginPath(); g.arc(cx, cy, 10, 0, 6.283); g.fill();
    }

    // Periodic table corner stamp: 10 / Ne / 20.18
    const bx = w - 340, by = 152, bw = 186, bh = 198;
    g.strokeStyle = C.neonCyan;
    g.lineWidth = 4;
    g.strokeRect(bx, by, bw, bh);
    label(g, "10", bx + 20, by + 34, { font: FONT.type(34), color: C.neonCyan, align: "left" });
    label(g, "Ne", bx + bw / 2, by + 104, { font: FONT.serif(900, 96), color: C.gold });
    label(g, "20.18", bx + bw / 2, by + 170, { font: FONT.type(28), color: C.neonCyan });

    // Top Gemini four-point sparkle emblem
    g.save();
    g.fillStyle = C.neonCyan;
    g.beginPath(); star4Path(g, w / 2, 290, 96, 20); g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath(); star4Path(g, w / 2, 290, 48, 10); g.fill();
    g.restore();

    // Main gold foil stamped title
    label(g, "GEMINI 4", w / 2, 486, { font: FONT.type(120), color: C.gold, spacing: 26 });
    label(g, "NEON", w / 2, 654, { font: FONT.serif(900, 224), color: C.neonCyan, spacing: 30, glow: C.neonCyan, glowBlur: 28 });

    // Subtitle rule + Chinese tagline
    g.strokeStyle = "rgba(229,193,108,0.55)";
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(420, 792); g.lineTo(w - 420, 792); g.stroke();
    label(g, "速度与深度 · 立体书", w / 2, 874, { font: FONT.serif(900, 82), color: C.gold, spacing: 14 });

    // Three pull-tab color pips
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(w / 2 + (i - 1) * 90, 998, 17, 0, 6.283);
      g.fillStyle = [C.neonCyan, C.neonViolet, C.neonMagenta][i];
      g.fill();
    }
    stampDistress(g, 0, 0, w, h, 9, 0.08);
  }
  return c;
}

export function drawPaperSheet(w, h, color, seed) {
  const c = canvas(w, h), g = c.getContext("2d");
  paperFill(g, w, h, color, { seed, fibres: 1.25 });
  return c;
}

// ------------------------------------------------------------------ pull-tabs, icons & tags
const TAB_ICONS = [
  (g, s) => { // lightning bolt (3x speed)
    g.beginPath();
    poly(g, [[s * 0.15, -s * 0.95], [-s * 0.62, s * 0.08], [-s * 0.04, s * 0.08], [-s * 0.2, s * 0.95], [s * 0.65, -s * 0.12], [s * 0.05, -s * 0.12]]);
    g.fill();
  },
  (g, s) => { // stacked layers / 1M infinity pages
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      poly(g, [[0, i * s * 0.44 - s * 0.34], [s * 0.9, i * s * 0.44], [0, i * s * 0.44 + s * 0.34], [-s * 0.9, i * s * 0.44]]);
      if (i === -1) g.fill(); else g.stroke();
    }
  },
  (g, s) => { // four-point Gemini neon star
    g.beginPath();
    star4Path(g, 0, 0, s * 0.96, s * 0.24);
    g.fill();
  },
];

function drawTabIcon(g, k, x, y, s, color) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = Math.max(5, s * 0.15);
  g.lineCap = "round";
  g.lineJoin = "round";
  TAB_ICONS[k](g, s);
  g.restore();
}

export function drawTab(k, w = 160, h = 512) {
  const c = canvas(w, h), g = c.getContext("2d");
  paperFill(g, w, h, K[k], { seed: 140 + k, fibres: 1.1, mottle: 0.07 });
  g.fillStyle = "rgba(255,255,255,0.22)";
  g.fillRect(0, 0, 12, h);
  g.fillStyle = "rgba(0,0,0,0.14)";
  g.fillRect(w - 8, 0, 8, h);
  return c;
}

export function drawTag(k, w = 768, h = 320) {
  const c = canvas(w, h), g = c.getContext("2d");
  cutPath(g, [[10, 10], [w - 10, 10], [w - 10, h - 10], [10, h - 10]], { seed: 150 + k, wobble: 1.4 });
  g.save();
  g.clip();
  paperFill(g, w, h, "#f6f0e4", { seed: 160 + k });
  g.fillStyle = K[k];
  g.fillRect(0, 0, w, 34);
  g.restore();
  drawTabIcon(g, k, 108, h / 2 + 16, 62, K[k]);
  label(g, K_LABEL[k], w / 2 + 64, h / 2 + 18, { font: FONT.serif(900, 124), color: K[k] });
  return c;
}

export function drawCheck(w = 256) {
  const c = canvas(w, w), g = c.getContext("2d");
  const b = (g) => poly(g, [[34, 128], [78, 90], [112, 138], [196, 34], [236, 76], [112, 214]]);
  stickerMargin(g, [b], 14);
  cutFill(g, b, C.coral, 93, { shadow: false });
  return c;
}

// ------------------------------------------------------------------ Beat 2: World backdrop scroll (Neon night craft)
export function drawWorld(w = 2048, h = 1180) {
  const c = canvas(w, h), g = c.getContext("2d"), r = stream(201);
  // Dusk-to-midnight indigo gradient with subtle warm paper horizon
  const sky = g.createLinearGradient(0, 0, 0, 820);
  sky.addColorStop(0, "#101730");
  sky.addColorStop(0.50, "#1c2b52");
  sky.addColorStop(0.82, "#463566");
  sky.addColorStop(1, "#d9886c");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  paperFill(g, w, h, "rgba(0,0,0,0)", { seed: 202, fibres: 0.9, mottle: 0.05 });

  // Cut-paper tiny stars + diamond sparkles
  for (let i = 0; i < 85; i++) {
    const x = r() * w, y = r() * 520, s = 2 + r() * 5;
    g.fillStyle = i % 5 === 0 ? "rgba(78,242,255,0.75)" : `rgba(250,240,215,${0.4 + r() * 0.5})`;
    if (i % 9 === 0) {
      g.beginPath(); star4Path(g, x, y, s * 3.2, s * 0.7); g.fill();
    } else {
      g.fillRect(x, y, s, s);
    }
  }

  // Concentric cut-paper orbital neon rings behind center stage
  g.save();
  g.strokeStyle = "rgba(78,242,255,0.22)";
  g.lineWidth = 4;
  for (const rad of [290, 410, 540]) {
    g.beginPath(); g.arc(w / 2, 460, rad, 0, 6.283); g.stroke();
  }
  g.restore();

  // Left: Periodic element Ne-10 paper moon medallion (placed cleanly clear of hero banner)
  cutFill(g, (g) => g.arc(320, 260, 134, 0, 6.283), "#f4e8ce", 203);
  g.strokeStyle = C.indigo;
  g.lineWidth = 5;
  g.beginPath(); g.arc(320, 260, 118, 0, 6.283); g.stroke();
  label(g, "10", 256, 202, { font: FONT.type(34), color: C.cyan });
  label(g, "Ne", 320, 268, { font: FONT.serif(900, 102), color: C.indigo });
  label(g, "NEON · 20.18", 320, 338, { font: FONT.type(24), color: C.coral });

  // Layered cut-paper twilight mountain ridge
  cutFill(g, (g) => poly(g, [[0, 820], [0, 650], [180, 580], [380, 650], [600, 540], [820, 640], [1040, 570], [1260, 660], [1500, 560], [1740, 630], [2048, 550], [2048, 820]]), "#2a3b62", 204);
  cutFill(g, (g) => poly(g, [[0, 840], [0, 710], [220, 670], [460, 735], [700, 665], [960, 740], [1220, 680], [1500, 745], [1800, 690], [2048, 730], [2048, 840]]), "#1c2848", 205);

  // Dark reflective horizon band with neon perspective lines
  cutFill(g, (g) => g.rect(0, 810, w, h - 810), "#141d38", 206, { shadow: false });
  g.strokeStyle = "rgba(78,242,255,0.34)";
  g.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const yy = 840 + i * 54;
    g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke();
  }
  for (let i = -7; i <= 7; i++) {
    g.beginPath(); g.moveTo(w / 2 + i * 95, 810); g.lineTo(w / 2 + i * 240, h); g.stroke();
  }

  // Left cut-paper studio houses with warm amber & cyan windows
  const houses = [
    [60, 110, 165, C.coral], [190, 92, 130, C.cyan], [302, 124, 195, C.violet],
    [445, 98, 145, C.gold], [562, 118, 125, C.coral],
  ];
  for (const [x, hw, hh, roof] of houses) {
    const base = 824;
    cutFill(g, (g) => g.rect(x, base - hh, hw, hh), "#efe3cc", 210 + x);
    cutFill(g, (g) => poly(g, [[x - 10, base - hh], [x + hw / 2, base - hh - 52], [x + hw + 10, base - hh]]), roof, 220 + x);
    for (let wy = base - hh + 24; wy < base - 22; wy += 36) {
      for (let wx = x + 16; wx < x + hw - 20; wx += 32) {
        if (r() < 0.78) {
          g.fillStyle = r() < 0.35 ? C.neonCyan : "#ffd86b";
          g.fillRect(wx, wy, 15, 18);
        }
      }
    }
  }

  // Right cut-paper Neon Prism Beacon Tower (analogous to the lighthouse in popup-book-constraints!)
  cutFill(g, (g) => poly(g, [[1510, 1180], [1540, 790], [1650, 710], [1810, 685], [1960, 705], [2048, 675], [2048, 1180]]), "#23253a", 230);
  const lx = 1765;
  cutFill(g, (g) => poly(g, [[lx - 62, 700], [lx + 62, 700], [lx + 40, 320], [lx - 40, 320]]), "#f3ece0", 232);
  g.save();
  g.beginPath(); poly(g, [[lx - 62, 700], [lx + 62, 700], [lx + 40, 320], [lx - 40, 320]]); g.clip();
  g.fillStyle = C.coral; for (let y = 345; y < 700; y += 110) g.fillRect(lx - 72, y, 144, 42);
  g.fillStyle = C.cyan; for (let y = 405; y < 700; y += 110) g.fillRect(lx - 72, y, 144, 16);
  g.restore();
  cutFill(g, (g) => g.rect(lx - 48, 260, 96, 62), C.neonCyan, 233);
  g.fillStyle = "rgba(78,242,255,0.42)";
  g.beginPath(); g.arc(lx, 290, 82, 0, 6.283); g.fill();
  cutFill(g, (g) => poly(g, [[lx - 58, 262], [lx, 200], [lx + 58, 262]]), C.indigo, 234);
  cutFill(g, (g) => g.rect(lx - 62, 320, 124, 14), "#1f1c24", 235);
  return c;
}

export function drawBeam(w = 1024, h = 256) {
  const c = canvas(w, h), g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, "rgba(78,242,255,0.88)");
  gr.addColorStop(0.5, "rgba(255,216,94,0.45)");
  gr.addColorStop(1, "rgba(78,242,255,0)");
  g.fillStyle = gr;
  g.beginPath(); poly(g, [[0, h / 2 - 12], [w, 0], [w, h], [0, h / 2 + 12]]); g.fill();
  return c;
}

// Midground speed waves & neon speed arch
export function drawWaves(w = 2048, h = 280) {
  const c = canvas(w, h), g = c.getContext("2d");
  const top = (g) => {
    g.moveTo(0, h);
    g.lineTo(0, 112);
    for (let x = 0; x < w; x += 256) {
      g.bezierCurveTo(x + 42, 34, x + 150, 22, x + 182, 78);
      g.bezierCurveTo(x + 198, 106, x + 228, 116, x + 256, 112);
    }
    g.lineTo(w, h);
    g.closePath();
  };
  cutFill(g, top, "#1a4d66", 240);
  g.save();
  g.beginPath(); top(g); g.clip();
  g.strokeStyle = C.neonCyan;
  g.lineWidth = 14;
  g.lineCap = "round";
  g.beginPath();
  for (let x = 0; x < w; x += 256) {
    g.moveTo(x + 24, 94);
    g.bezierCurveTo(x + 62, 46, x + 142, 38, x + 174, 80);
  }
  g.stroke();
  g.fillStyle = "#123449";
  g.fillRect(0, 185, w, h);
  g.restore();
  return c;
}

export function drawSpeedArch(w = 1800, h = 860) {
  const c = canvas(w, h), g = c.getContext("2d");
  const outer = (g) => {
    g.arc(w / 2, h, 770, Math.PI, 0, false);
    g.lineTo(w / 2 + 635, h);
    g.arc(w / 2, h, 635, 0, Math.PI, true);
    g.closePath();
  };
  stickerMargin(g, [outer], 18);
  cutFill(g, outer, "#21294a", 260, { shadow: false });
  // Glowing neon speed tracks along the full unbroken arch
  neonPath(g, (g) => { g.arc(w / 2, h, 728, Math.PI * 1.03, -0.03, false); }, C.neonCyan, 10);
  neonPath(g, (g) => { g.arc(w / 2, h, 682, Math.PI * 1.06, -0.06, false); }, C.neonMagenta, 7);
  // Speed tick marks
  g.strokeStyle = C.gold;
  g.lineWidth = 6;
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (Math.PI * i) / 12;
    g.beginPath();
    g.moveTo(w / 2 + Math.cos(a) * 644, h + Math.sin(a) * 644);
    g.lineTo(w / 2 + Math.cos(a) * 668, h + Math.sin(a) * 668);
    g.stroke();
  }
  return c;
}

export function drawSpeedBadge(which, w = 580, h = 310) {
  const c = canvas(w, h), g = c.getContext("2d");
  const isLeft = which === 0;
  const body = (g) => rr(g, 24, 24, w - 48, h - 48, 26);
  stickerMargin(g, [body], 14);
  cutFill(g, body, "#f6f0e4", 270 + which, { shadow: false });
  g.save();
  g.beginPath(); body(g); g.clip();
  g.fillStyle = isLeft ? C.cyan : C.coral;
  g.fillRect(24, 24, w - 48, 86);
  g.restore();
  label(g, isLeft ? "SPEED" : "EFFICIENCY", w / 2, 68, { font: FONT.type(46), color: "#fbf6ec", spacing: 8 });
  label(g, isLeft ? "3× 极速" : "60% 成本", w / 2, 202, { font: FONT.serif(900, 118), color: isLeft ? C.indigo : C.coral });
  return c;
}

// ------------------------------------------------------------------ Beat 3 & 4: Accordion Panels (Ink vs Neon!)
export function drawPanelFrame(i, w = 1024, h = 880) {
  const c = canvas(w, h), g = c.getContext("2d");
  paperFill(g, w, h, "#f4ede0", { seed: 400 + i, fibres: 1 });
  // Film sprocket cutouts at top & bottom (signature popup-book-constraints motif!)
  g.save();
  g.globalCompositeOperation = "destination-out";
  for (let k = 0; k < 11; k++) {
    g.beginPath(); rr(g, 34 + k * 88, 12, 42, 24, 6); g.fill();
    g.beginPath(); rr(g, 34 + k * 88, h - 38, 42, 24, 6); g.fill();
  }
  g.restore();
  label(g, PANEL_CODES[i], 54, 118, { font: FONT.type(74), color: "#4b453e", align: "left" });
  label(g, PANEL_TITLES[i], w - 52, 120, { font: FONT.serif(900, 108), color: C.indigo, align: "right" });
  g.strokeStyle = "#26221e";
  g.lineWidth = 7;
  g.strokeRect(54, 196, 916, 564);
  // Crisp large bottom kicker
  label(g, "GEMINI 4 NEON · 1M", w / 2, h - 78, { font: FONT.type(44), color: "#5e574f", spacing: 5 });
  return c;
}

function panelArtScene(shape, idx, W, H) {
  if (idx === 0) { // REPO 代码库
    shape("frame", (g) => rr(g, 70, 56, W - 140, H - 112, 22));
    shape("bar", (g) => g.rect(70, 56, W - 140, 62));
    shape("accent", (g) => {
      g.arc(118, 87, 11, 0, 6.283); g.moveTo(164, 87); g.arc(153, 87, 11, 0, 6.283); g.moveTo(199, 87); g.arc(188, 87, 11, 0, 6.283);
    });
    // Left file tree nodes
    shape("line", (g) => {
      g.moveTo(140, 160); g.lineTo(140, 420);
      for (const y of [190, 260, 330, 400]) { g.moveTo(140, y); g.lineTo(220, y); }
    });
    shape("node", (g) => {
      for (const y of [190, 260, 330, 400]) rr(g, 225, y - 16, 120, 32, 8);
    });
    // Right bold </> code symbol + code lines
    shape("hero", (g) => {
      g.moveTo(510, 225); g.lineTo(445, 290); g.lineTo(510, 355);
      g.moveTo(645, 225); g.lineTo(710, 290); g.lineTo(645, 355);
      g.moveTo(600, 198); g.lineTo(555, 382);
    });
    shape("accent2", (g) => {
      rr(g, 430, 408, 290, 24, 8);
    });
  } else if (idx === 1) { // STEM 深度推导
    // Coordinate grid / orbital atom + prism
    shape("line", (g) => {
      g.moveTo(120, H * 0.72); g.lineTo(W - 120, H * 0.72);
      g.moveTo(170, 90); g.lineTo(170, H - 80);
    });
    shape("hero", (g) => {
      g.save(); g.translate(W * 0.52, H * 0.45);
      g.ellipse(0, 0, 230, 86, 0.45, 0, 6.283);
      g.restore();
    });
    shape("accent", (g) => {
      g.save(); g.translate(W * 0.52, H * 0.45);
      g.ellipse(0, 0, 230, 86, -0.45, 0, 6.283);
      g.restore();
    });
    shape("accent2", (g) => {
      g.save(); g.translate(W * 0.52, H * 0.45);
      g.ellipse(0, 0, 230, 86, 1.57, 0, 6.283);
      g.restore();
    });
    shape("node", (g) => g.arc(W * 0.52, H * 0.45, 42, 0, 6.283));
    shape("line", (g) => {
      g.moveTo(180, H * 0.68);
      for (let x = 0; x <= 560; x += 20) g.lineTo(180 + x, H * 0.68 - Math.sin((x / 560) * Math.PI * 2) * 58);
    });
  } else if (idx === 2) { // 1M 长文档
    // Layered panoramic open folios + sweeping connection arc
    for (let k = 0; k < 4; k++) {
      const x = 110 + k * 172, y = 130 + (k % 2 ? 32 : 0);
      shape("frame", (g) => rr(g, x, y, 152, 260, 12));
      shape("line", (g) => {
        for (let r = 0; r < 6; r++) {
          g.moveTo(x + 22, y + 48 + r * 34);
          g.lineTo(x + 130 - (r % 2) * 24, y + 48 + r * 34);
        }
      });
    }
    shape("hero", (g) => {
      g.moveTo(120, 445);
      g.bezierCurveTo(300, 320, 600, 520, 790, 115);
    });
    shape("accent", (g) => {
      star4Path(g, 790, 115, 48, 12);
    });
  } else { // AGENT 工作流
    const pts = [[170, 265], [385, 145], [385, 385], [610, 265], [765, 265]];
    shape("line", (g) => {
      g.moveTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); g.lineTo(pts[3][0], pts[3][1]);
      g.moveTo(pts[0][0], pts[0][1]); g.lineTo(pts[2][0], pts[2][1]); g.lineTo(pts[3][0], pts[3][1]);
      g.moveTo(pts[3][0], pts[3][1]); g.lineTo(pts[4][0], pts[4][1]);
    });
    shape("frame", (g) => {
      for (const [x, y] of [pts[0], pts[1], pts[2], pts[3]]) {
        g.moveTo(x + 56, y); g.arc(x, y, 56, 0, 6.283);
      }
    });
    shape("hero", (g) => {
      star4Path(g, pts[4][0], pts[4][1], 76, 18);
    });
    shape("accent", (g) => {
      g.arc(pts[1][0], pts[1][1], 22, 0, 6.283);
      g.moveTo(pts[2][0] + 22, pts[2][1]); g.arc(pts[2][0], pts[2][1], 22, 0, 6.283);
    });
    shape("accent2", (g) => {
      g.arc(pts[3][0], pts[3][1], 26, 0, 6.283);
    });
  }
}

export function drawShot(idx, look, W = 912, H = 540) {
  const c = canvas(W, H), g = c.getContext("2d");
  if (look === "ink") {
    paperFill(g, W, H, "#f3ecde", { seed: 300 + idx, fibres: 0.9 });
    // Faint blueprint grid
    g.strokeStyle = "rgba(42,38,34,0.08)";
    g.lineWidth = 2;
    for (let x = 0; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const fills = { frame: "#ebe2d0", bar: "#ddd3be", node: "#d5cbb6", accent: "#c8b99e", accent2: "#c8b99e" };
    const shape = (role, build) => {
      g.save();
      g.beginPath(); build(g);
      g.lineJoin = "round"; g.lineCap = "round";
      if (fills[role]) { g.fillStyle = fills[role]; g.fill(); }
      g.strokeStyle = role === "hero" ? "#2a2622" : "#443e38";
      g.lineWidth = role === "hero" ? 9 : 4.5;
      g.stroke();
      g.restore();
    };
    panelArtScene(shape, idx, W, H);
    label(g, "DRAFT", W - 36, H - 40, { font: FONT.type(42), color: "#7a7065", align: "right" });
  } else {
    // NEON GLOW LOOK!
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0c0a24");
    bg.addColorStop(0.55, "#1b1140");
    bg.addColorStop(1, "#09081b");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    paperFill(g, W, H, "rgba(0,0,0,0)", { seed: 350 + idx, fibres: 0.5, mottle: 0.03 });
    // Subtle neon scan grid
    g.strokeStyle = "rgba(78,242,255,0.10)";
    g.lineWidth = 2;
    for (let x = 0; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

    const pals = [
      { frame: "#4ef2ff", bar: "#2897b8", line: "#4ef2ff", node: "#b18cff", hero: "#ffd85e", accent: "#ff4f9e", accent2: "#4ef2ff" },
      { frame: "#ff4f9e", bar: "#ff4f9e", line: "#4ef2ff", node: "#ffd85e", hero: "#ff4f9e", accent: "#4ef2ff", accent2: "#b18cff" },
      { frame: "#ffd85e", bar: "#ffd85e", line: "#4ef2ff", node: "#ff7452", hero: "#ff4f9e", accent: "#4ef2ff", accent2: "#ffd85e" },
      { frame: "#b18cff", bar: "#b18cff", line: "#4ef2ff", node: "#ffd85e", hero: "#4ef2ff", accent: "#ff4f9e", accent2: "#ffd85e" },
    ][idx];

    const shape = (role, build) => {
      const col = pals[role] || C.neonCyan;
      const lw = role === "hero" ? 11 : role === "line" ? 5 : 6.5;
      const fa = role === "node" || role === "accent" || role === "hero" ? 0.24 : 0.08;
      neonPath(g, build, col, lw, fa);
    };
    panelArtScene(shape, idx, W, H);
    label(g, "NEON ON", W - 36, H - 40, { font: FONT.type(44), color: NEON_COLORS[idx], align: "right", glow: NEON_COLORS[idx], glowBlur: 16 });
  }
  return c;
}

export function drawNeonBadge(i, w = 520, h = 160) {
  const c = canvas(w, h), g = c.getContext("2d");
  cutPath(g, [[6, 6], [w - 6, 6], [w - 6, h - 6], [6, h - 6]], { seed: 430 + i, wobble: 1.1 });
  g.save();
  g.clip();
  paperFill(g, w, h, "#171836", { seed: 440 + i, fibres: 0.7 });
  g.strokeStyle = NEON_COLORS[i];
  g.lineWidth = 11;
  g.strokeRect(12, 12, w - 24, h - 24);
  g.restore();
  label(g, NEON_BADGES[i], w / 2, h / 2 + 4, {
    font: FONT.serif(900, 94),
    color: NEON_COLORS[i],
    spacing: 10,
    glow: NEON_COLORS[i],
    glowBlur: 18,
  });
  return c;
}

// ------------------------------------------------------------------ Beat 3: Cut-paper 3D standee props
export function drawProp(i, w = 640, h = 512) {
  const c = canvas(w, h), g = c.getContext("2d");
  const parts = [];
  const P = (color, build, seed) => parts.push({ color, build, seed });
  if (i === 0) { // Retro paper computer terminal </>
    P("#e8e0cf", (g) => { rr(g, 136, 56, 368, 296, 26); g.rect(250, 352, 140, 44); rr(g, 110, 396, 420, 68, 12); }, 501);
    P("#141c32", (g) => rr(g, 178, 96, 284, 212, 22), 502);
    P(C.neonCyan, (g) => { g.rect(210, 134, 130, 18); g.rect(210, 178, 195, 18); g.rect(210, 222, 115, 18); }, 503);
    P(C.neonMagenta, (g) => g.rect(340, 222, 85, 18), 504);
    P("#8f887a", (g) => { for (let k = 0; k < 8; k++) g.rect(144 + k * 45, 412, 30, 16); }, 505);
  } else if (i === 1) { // Orbital STEM Atom standee
    P("#222645", (g) => g.rect(308, 320, 24, 160), 510);
    P("#222645", (g) => rr(g, 210, 446, 220, 36, 12), 511);
    P(C.violet, (g) => { g.save(); g.translate(320, 210); g.rotate(0.5); rr(g, -180, -48, 360, 96, 48); g.restore(); }, 512);
    P(C.cyan, (g) => { g.save(); g.translate(320, 210); g.rotate(-0.5); rr(g, -180, -48, 360, 96, 48); g.restore(); }, 513);
    P("#171b36", (g) => g.arc(320, 210, 74, 0, 6.283), 514);
    P(C.neonGold, (g) => star4Path(g, 320, 210, 62, 16), 515);
  } else if (i === 2) { // 1M Stacked Archival Books Tower
    P(C.indigo, (g) => rr(g, 120, 354, 400, 96, 14), 521);
    P(C.cyan, (g) => rr(g, 146, 260, 356, 92, 14), 522);
    P(C.violet, (g) => rr(g, 166, 168, 316, 90, 14), 523);
    P(C.coral, (g) => rr(g, 188, 78, 272, 88, 14), 524);
    P(C.cream, (g) => { g.rect(146, 378, 348, 48); g.rect(170, 282, 308, 44); g.rect(190, 190, 268, 42); g.rect(210, 100, 228, 40); }, 525);
    P(C.gold, (g) => poly(g, [[410, 78], [454, 78], [454, 210], [432, 180], [410, 210]]), 526);
  } else { // Agent Interlocking Paper Gears
    const gear = (cx, cy, rOut, rIn, teeth) => (g) => {
      for (let t = 0; t < teeth; t++) {
        const a0 = (t / teeth) * Math.PI * 2;
        const a1 = ((t + 0.35) / teeth) * Math.PI * 2;
        const a2 = ((t + 0.5) / teeth) * Math.PI * 2;
        const a3 = ((t + 0.85) / teeth) * Math.PI * 2;
        const p0 = [cx + Math.cos(a0) * rIn, cy + Math.sin(a0) * rIn];
        const p1 = [cx + Math.cos(a1) * rOut, cy + Math.sin(a1) * rOut];
        const p2 = [cx + Math.cos(a2) * rOut, cy + Math.sin(a2) * rOut];
        const p3 = [cx + Math.cos(a3) * rIn, cy + Math.sin(a3) * rIn];
        if (t === 0) g.moveTo(p0[0], p0[1]); else g.lineTo(p0[0], p0[1]);
        g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(p3[0], p3[1]);
      }
      g.closePath();
    };
    P(C.indigo, gear(245, 290, 152, 118, 10), 531);
    P(C.coral, gear(430, 195, 118, 90, 8), 532);
    P(C.cream, (g) => { g.arc(245, 290, 56, 0, 6.283); g.moveTo(430 + 42, 195); g.arc(430, 195, 42, 0, 6.283); }, 533);
    P(C.neonCyan, (g) => star4Path(g, 245, 290, 42, 10), 534);
  }
  stickerMargin(g, parts.map((p) => p.build), 16);
  for (const p of parts) cutFill(g, p.build, p.color, p.seed, { shadow: false });
  if (i === 2) label(g, "1M", 320, 404, { font: FONT.type(42), color: C.indigo });
  return c;
}

// ------------------------------------------------------------------ Beat 4 & 5: Hero Gemini Star Paper Lantern
export function drawStarLantern(w = 1024, h = 1024, emissiveOnly = false) {
  const c = canvas(w, h), g = c.getContext("2d");
  const cx = w / 2, cy = h / 2 + 12;
  const outerRing = (g) => g.arc(cx, cy, 355, 0, 6.283);
  const outerStar = (g) => star4Path(g, cx, cy, 468, 112);

  if (!emissiveOnly) {
    stickerMargin(g, [outerRing, outerStar], 22);
    cutFill(g, outerRing, "#161d3a", 610, { shadow: false });
    cutFill(g, outerStar, "#212a52", 611, { shadow: false });
  } else {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, w, h);
  }

  // Concentric neon paper-lantern glow layers
  neonPath(g, (g) => g.arc(cx, cy, 316, 0, 6.283), C.neonViolet, 10, 0.08);
  neonPath(g, (g) => g.arc(cx, cy, 260, 0, 6.283), C.neonMagenta, 8, 0.10);
  neonPath(g, (g) => star4Path(g, cx, cy, 412, 92), C.neonCyan, 14, 0.24);
  neonPath(g, (g) => star4Path(g, cx, cy, 278, 64), C.neonMagenta, 10, 0.34);

  // Warm blazing lantern core
  const rad = g.createRadialGradient(cx, cy, 8, cx, cy, 210);
  rad.addColorStop(0, "rgba(255,255,255,0.98)");
  rad.addColorStop(0.32, "rgba(130,248,255,0.90)");
  rad.addColorStop(0.68, "rgba(255,100,175,0.45)");
  rad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = rad;
  g.beginPath(); star4Path(g, cx, cy, 240, 62); g.fill();

  label(g, "Ne", cx, cy - 8, { font: FONT.serif(900, 124), color: "#121830" });
  label(g, "10", cx, cy + 72, { font: FONT.type(44), color: "#121830" });
  return c;
}

export function drawHeroBanner(w = 1480, h = 390, emissiveOnly = false) {
  const c = canvas(w, h), g = c.getContext("2d");
  const pts = [[48, 34], [w - 48, 34], [w - 18, h / 2], [w - 48, h - 34], [48, h - 34], [18, h / 2]];
  const body = (g) => poly(g, pts);
  if (!emissiveOnly) {
    stickerMargin(g, [body], 16);
    cutFill(g, body, "#141a35", 650, { shadow: false });
  } else {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, w, h);
  }
  neonPath(g, (g) => poly(g, [[68, 54], [w - 68, 54], [w - 44, h / 2], [w - 68, h - 54], [68, h - 54], [44, h / 2]]), C.neonCyan, 9, 0.08);
  label(g, "GEMINI 4 NEON", w / 2, h / 2 - 30, {
    font: FONT.serif(900, 142),
    color: "#ffffff",
    spacing: 14,
    glow: C.neonCyan,
    glowBlur: 26,
  });
  label(g, "3× SPEED  ·  1M CONTEXT  ·  Ne 10", w / 2, h / 2 + 78, {
    font: FONT.type(52),
    color: C.neonGold,
    spacing: 6,
    glow: C.neonGold,
    glowBlur: 14,
  });
  return c;
}

export function drawSparkle(color, w = 256) {
  const c = canvas(w, w), g = c.getContext("2d");
  const s = (g) => star4Path(g, w / 2, w / 2, 102, 22);
  stickerMargin(g, [s], 10, "#ffffff");
  neonPath(g, s, color, 10, 0.85);
  return c;
}

export function drawPlaySpark(w = 256) {
  const c = canvas(w, w), g = c.getContext("2d");
  const s = (g) => star4Path(g, w / 2, w / 2, 94, 24);
  stickerMargin(g, [s], 12);
  neonPath(g, s, C.neonGold, 10, 0.9);
  return c;
}
