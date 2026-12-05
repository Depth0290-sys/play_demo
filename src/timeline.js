// timeline.js — single source of timing truth for the 16.0s Gemini 4 Neon pop-up book promo (1080x1080).
// Features smooth 30fps camera choreography with intimate close-ups on each of the 4 capability cards!

export const DURATION = 16.0;

// Burned-in torn paper-strip captions (larger, punchier copy across 5 beats)
export const CUES = [
  { n: 1, start: 0.20, end: 2.15, text: "Gemini 4 Neon · 轻快又有深度" },
  { n: 2, start: 2.35, end: 4.65, text: "3× 极速响应 · 成本直降 40%" },
  { n: 3, start: 4.90, end: 9.05, text: "1M 上下文 · 四大场景一页装下" },
  { n: 4, start: 9.30, end: 12.45, text: "纸艺点亮霓虹 · 复杂任务秒解" },
  { n: 5, start: 12.70, end: 15.85, text: "Gemini 4 Neon · 速度与深度平衡" },
];

// Picture & sound events (seconds)
export const T = {
  // Beat 1 · Closed cloth hardcover → pull-tabs emerge → book opens & tags pop up
  tabsOut: 0.25,
  tabStep: 0.09,
  bookOpen: 0.95,
  fan: 1.42,
  tagsUp: 1.50,
  tagStep: 0.09,

  // Beat 2 · Tab 0 (3× 极速): backdrop scroll unrolls, neon horizon, speed arch & big badges rise
  pull: [2.30, 4.85, 9.25],
  scroll: [2.48, 3.18],
  waves: 2.86,
  arch: 3.12,
  beam: 3.38,
  speedBadges: 3.52,
  badgeStep: 0.16,

  // Beat 3 · Tab 1 (1M 上下文): 4-panel accordion rises & unfolds, then camera gives each card a close-up!
  accRise: 4.98,
  accOpen: [5.12, 5.72],
  // Each card & its 3D standee prop land right as the close-up camera arrives on that card!
  eraIn: 5.78,
  eraStep: 0.78, // Card 0: 5.78, Card 1: 6.56, Card 2: 7.34, Card 3: 8.12

  // Beat 4 · Tab 2 (霓虹点亮): camera sweeps across cards as 6-slat louvers flip into Neon, then Star Lantern rises
  slats: 9.45,
  slatStep: 0.42, // Card 0: 9.45, Card 1: 9.87, Card 2: 10.29, Card 3: 10.71
  slatLag: 0.038,
  slatDur: 0.20,
  starRise: 11.15,
  neonOn: [11.05, 11.80],
  play: 11.30,
  dwell: [0.24, 0.22, 0.22, 0.34],

  // Beat 5 · Bright luminous Hero Showcase: checkmarks, crowning GEMINI 4 NEON banner & sparkles
  checks: 12.60,
  checkStep: 0.10,
  bannerRise: 12.88,
  sparkles: 13.10,
  spot: [13.20, 14.10],
};

// Camera choreography tuned for 1080x1080 (1:1 square) with intimate close-up sweeps on every card!
// PANEL_CX approx: [-1.72, -0.58, 0.58, 1.72] at z ≈ 1.68..1.85
export const SHOTS = [
  // Beat 1: Closed book hero shot → opens cleanly
  { t: 0.00, tgt: [0.00, 0.16, 1.55], dist: 10.5, elev: 36, azim: -9 },
  { t: 0.88, tgt: [0.00, 0.22, 1.55], dist: 10.2, elev: 34, azim: -5 },
  { t: 2.05, tgt: [0.00, 0.78, 1.65], dist: 11.5, elev: 26, azim: -8 },

  // Beat 2: Unrolling skyline + full neon arch + large 3x / 60% speed badges
  { t: 3.35, tgt: [0.00, 0.88, 1.58], dist: 11.0, elev: 24, azim: 6 },
  { t: 4.65, tgt: [0.00, 0.84, 1.62], dist: 10.9, elev: 24, azim: 6 },

  // Beat 3: Dedicated close-up camera tour across all 4 cards (Card 1 → 2 → 3 → 4)!
  { t: 5.55, tgt: [-1.62, 0.68, 1.76], dist: 5.95, elev: 17.5, azim: -9 }, // Card 0: REPO 代码库
  { t: 6.18, tgt: [-1.62, 0.68, 1.76], dist: 5.85, elev: 17.0, azim: -7 }, // Hold Card 0
  { t: 6.62, tgt: [-0.54, 0.68, 1.84], dist: 5.85, elev: 17.0, azim: -3 }, // Card 1: STEM 推导
  { t: 7.04, tgt: [-0.54, 0.68, 1.84], dist: 5.85, elev: 17.0, azim: -1 }, // Hold Card 1
  { t: 7.46, tgt: [0.54, 0.68, 1.76], dist: 5.85, elev: 17.0, azim: 2 },   // Card 2: 1M 长文档
  { t: 7.88, tgt: [0.54, 0.68, 1.76], dist: 5.85, elev: 17.0, azim: 4 },   // Hold Card 2
  { t: 8.32, tgt: [1.62, 0.68, 1.84], dist: 5.95, elev: 17.5, azim: 8 },   // Card 3: AGENT 工作流
  { t: 8.95, tgt: [1.62, 0.68, 1.84], dist: 6.15, elev: 18.0, azim: 9 },   // Hold Card 3

  // Beat 4: Intimate Neon flip-slat sweep left → right, then pull out for the Star Lantern eruption!
  { t: 9.52, tgt: [-1.35, 0.74, 1.72], dist: 6.85, elev: 18.5, azim: -6 }, // Follow Card 0–1 neon flip
  { t: 10.65, tgt: [1.15, 0.78, 1.74], dist: 7.35, elev: 19.0, azim: 6 },  // Follow Card 2–3 neon flip
  { t: 11.75, tgt: [0.00, 0.96, 1.62], dist: 10.6, elev: 22.5, azim: -3 }, // Reveal towering Star Lantern

  // Beat 5: Bright heroic square portrait showcasing full book, crowning banner & all 3 pull-tabs
  { t: 13.10, tgt: [0.00, 0.95, 1.58], dist: 11.6, elev: 24.0, azim: -4 },
  { t: 16.00, tgt: [0.00, 0.95, 1.58], dist: 11.35, elev: 23.5, azim: 4 },
];
