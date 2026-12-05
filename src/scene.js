// scene.js — the 1080x1080 Gemini 4 Neon pop-up book stage.
// Builds every cut-paper & glowing-lantern object once, then poses the whole world as a pure
// function of held-frame time (TIME cadence in handmade.js). All timing lives in timeline.js.
import * as THREE from "three";
import { makeClock, createPost, srnd } from "./handmade.js";
import { toTexture, FONT, setMaxAniso } from "./paper.js";
import * as A from "./art.js";
import { T, SHOTS, CUES } from "./timeline.js";

const W = 1080, H = 1080, HP = Math.PI / 2, DEG = Math.PI / 180;

// ---------------------------------------------------------------- renderer + stop-motion params
const cnv = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({
  canvas: cnv,
  antialias: false,
  preserveDrawingBuffer: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
setMaxAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

const VARS = { fps: 12, jitter: 0.45, boil: 0.55, matter: 0.85, flicker: 0.45 };
const frameAt = makeClock(VARS.fps);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f0b09);
scene.fog = new THREE.Fog(0x0f0b09, 18, 38);
const camera = new THREE.PerspectiveCamera(31, W / H, 0.5, 90);
const post = createPost(renderer, W, H);

// ---------------------------------------------------------------- math & easing
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const E = {
  lin: (u) => u,
  out: (u) => 1 - Math.pow(1 - u, 3),
  in: (u) => u * u * u,
  inOut: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  sine: (u) => -(Math.cos(Math.PI * u) - 1) / 2,
  back: (u) => 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2),
};

function tr(keys) {
  const isArr = Array.isArray(keys[0][1]);
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t < keys[i][0]) {
        const [t0, v0] = keys[i - 1], [t1, v1, e] = keys[i];
        const u = t1 > t0 ? (e || E.inOut)((t - t0) / (t1 - t0)) : 1;
        return isArr ? v0.map((a, k) => a + (v1[k] - a) * u) : v0 + (v1 - v0) * u;
      }
    }
    return keys[keys.length - 1][1];
  };
}
const within = (t, a, b) => t >= a && t < b;

// ---------------------------------------------------------------- materials + mesh helpers
function tex(c, o) { return toTexture(c, o); }
function paperMat(map, { alpha = false, side = THREE.DoubleSide, rough = 0.92, color = 0xffffff, emissive = 0x000000, emissiveMap = null, emissiveIntensity = 0 } = {}) {
  return new THREE.MeshStandardMaterial({
    map,
    color,
    roughness: rough,
    metalness: 0,
    side,
    alphaTest: alpha ? 0.45 : 0,
    emissive,
    emissiveMap,
    emissiveIntensity,
  });
}
function geoPlane(w, h, anchor = "center") {
  const g = new THREE.PlaneGeometry(w, h);
  if (anchor === "bottom") g.translate(0, h / 2, 0);
  else if (anchor === "top") g.translate(0, -h / 2, 0);
  else if (anchor === "leftBottom") g.translate(w / 2, h / 2, 0);
  else if (anchor === "left") g.translate(w / 2, 0, 0);
  return g;
}
function flatGeo(w, h) { return new THREE.PlaneGeometry(w, h).rotateX(-HP); }
function mk(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
const group = (parent) => { const g = new THREE.Group(); (parent || scene).add(g); return g; };

// Stop-motion hand-placed jitter (SPACE)
function jit(o, id, fr, amt, rotAmt) {
  const j = VARS.jitter;
  if (j <= 0 || amt <= 0) return;
  o.position.x += srnd(id, fr, 1) * amt * j;
  o.position.z += srnd(id, fr, 2) * amt * j;
  o.position.y += srnd(id, fr, 3) * amt * 0.3 * j;
  const ra = (rotAmt == null ? amt * 0.9 : rotAmt) * j;
  o.rotation.y += srnd(id, fr, 4) * ra;
  o.rotation.z += srnd(id, fr, 5) * ra * 0.6;
}

// ---------------------------------------------------------------- book dimensions (tuned for 1:1 square!)
const BW = 5.5, BD = 3.25, FLOOR_Y = 0.062, PIV_Y = 0.088;
const L = 1.16, PH = L * 880 / 1024, PIC_W = L * 916 / 1024, PIC_H = PH * 564 / 880;
const PIC_X = L * (54 + 458) / 1024, PIC_Y = PH - PH * (196 + 282) / 880;
const ACC_X0 = -2.26, ACC_Z0 = 1.62, ALPHA_OPEN = 11 * DEG, ALPHA_SHUT = 88 * DEG;
const TAB_X = [-1.48, 0, 1.48], TAB_LEN = 0.96, FAN = 0.14, TAB_Z = 2.52, PULL = 0.26, TAG_TILT = -0.46;

function chain(alpha) {
  const pts = [[ACC_X0, 0]], yaws = [];
  for (let i = 0; i < 4; i++) {
    const s = i % 2 === 0 ? 1 : -1, [x, z] = pts[i];
    pts.push([x + L * Math.cos(alpha), z + s * L * Math.sin(alpha)]);
    yaws.push(-s * alpha);
  }
  return { pts, yaws };
}
const OPEN_CHAIN = chain(ALPHA_OPEN);
const PANEL_CX = [0, 1, 2, 3].map((i) => (OPEN_CHAIN.pts[i][0] + OPEN_CHAIN.pts[i + 1][0]) / 2);

// ---------------------------------------------------------------- build world
const O = {};

async function build() {
  await Promise.all([
    document.fonts.load(FONT.serif(900, 64)),
    document.fonts.load(FONT.serif(500, 64)),
    document.fonts.load(FONT.type(64)),
  ]).catch(() => null);

  // ----- Studio lighting: warm overhead tabletop key spot + cool rim + bounce + Neon PointLights!
  const key = new THREE.SpotLight(0xffe1be, 3.2, 0, 0.68, 0.85, 0);
  key.position.set(-5.8, 12.2, 9.6);
  key.target.position.set(0, 0.2, 1.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 36;
  key.shadow.bias = -0.00018;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 3;
  scene.add(key, key.target);

  const rim = new THREE.DirectionalLight(0xd5e2ff, 0.55);
  rim.position.set(6, 7, -8);
  const bounce = new THREE.DirectionalLight(0xffd2a6, 0.44);
  bounce.position.set(8, 4.5, 6.5);
  const fill = new THREE.HemisphereLight(0xfff0df, 0x261a14, 0.65);
  scene.add(rim, bounce, fill);

  // Real Neon PointLights inside the pop-up book (ignite in Beat 4!)
  const neonCyan = new THREE.PointLight(0x4ef2ff, 0, 9.5, 1.6);
  neonCyan.position.set(-0.9, 1.85, 1.15);
  const neonMag = new THREE.PointLight(0xff4f9e, 0, 9.5, 1.6);
  neonMag.position.set(1.1, 1.75, 1.45);
  const neonCore = new THREE.PointLight(0xffdf80, 0, 7.5, 1.5);
  neonCore.position.set(0.0, 2.05, 0.85);
  scene.add(neonCyan, neonMag, neonCore);

  O.key = key; O.keyBase = key.intensity;
  O.neonCyan = neonCyan; O.neonMag = neonMag; O.neonCore = neonCore;

  // ----- Walnut table
  const tableTex = tex(A.drawTable(2048), { repeat: [6, 6] });
  const table = mk(
    new THREE.PlaneGeometry(50, 50).rotateX(-HP),
    new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.78, metalness: 0 }),
    { cast: false }
  );
  scene.add(table);

  // ----- Cloth-bound Pop-Up Book
  const clothTex = tex(A.drawCover(1024, 610, false), { repeat: [3, 2] });
  const clothMat = new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.84 });
  const creamTex = tex(A.drawPaperSheet(2048, 1180, "#f4ede0", 801));

  const book = group();
  O.book = book;
  const bottomBoard = mk(new THREE.BoxGeometry(BW + 0.22, 0.055, BD + 0.18), clothMat);
  bottomBoard.position.set(0, 0.0275, BD / 2 + 0.02);
  const floorPage = mk(flatGeo(BW, BD), paperMat(creamTex));
  floorPage.position.set(0, FLOOR_Y, BD / 2);
  const spine = mk(new THREE.BoxGeometry(BW + 0.22, 0.13, 0.10), clothMat);
  spine.position.set(0, 0.065, -0.04);
  const block = mk(
    new THREE.BoxGeometry(BW - 0.10, 0.028, BD - 0.06),
    new THREE.MeshStandardMaterial({ color: 0xefe6d6, roughness: 0.95 })
  );
  block.position.set(0, 0.068, BD / 2);
  book.add(bottomBoard, floorPage, spine, block);
  O.block = block;

  // Hinged Cover + Backdrop Frame
  const cover = group(book);
  cover.position.set(0, PIV_Y, 0);
  const bf = group(cover);
  bf.rotation.x = HP;
  const backPage = mk(geoPlane(BW, BD, "bottom"), paperMat(creamTex));
  backPage.position.z = 0.003;
  const topBoard = mk(new THREE.BoxGeometry(BW + 0.22, BD + 0.18, 0.055).translate(0, BD / 2 + 0.02, 0), clothMat);
  topBoard.position.z = -0.032;
  const titleTex = tex(A.drawCover(2048, 1220, true));
  const title = mk(
    new THREE.PlaneGeometry(BW, BD).rotateX(Math.PI),
    new THREE.MeshStandardMaterial({ map: titleTex, roughness: 0.56, metalness: 0.08 }),
    { cast: false }
  );
  title.position.set(0, BD / 2 + 0.02, -0.061);
  bf.add(backPage, topBoard, title);
  O.cover = cover; O.bf = bf;

  // World scroll (unrolls down the backdrop) + spinning roller + beacon beam
  const worldTex = tex(A.drawWorld());
  const scrollMesh = mk(geoPlane(BW + 0.02, BD + 0.02, "top"), paperMat(worldTex), { cast: false });
  scrollMesh.position.set(0, BD + 0.01, 0.008);
  const roller = mk(
    new THREE.CylinderGeometry(0.075, 0.075, BW + 0.1, 24).rotateZ(HP),
    paperMat(tex(A.drawPaperSheet(512, 256, "#efe6d4", 802)))
  );
  const beam = new THREE.Mesh(
    geoPlane(2.1, 0.52, "left"),
    new THREE.MeshBasicMaterial({ map: tex(A.drawBeam()), transparent: true, depthWrite: false, opacity: 0.88, side: THREE.DoubleSide })
  );
  beam.position.set(-BW / 2 + BW * (1765 / 2048), BD * (1 - 290 / 1180), 0.022);
  bf.add(scrollMesh, roller, beam);
  O.scroll = scrollMesh; O.worldTex = worldTex; O.roller = roller; O.beam = beam;

  // Helper for rising standee layers
  const standee = (w, h, map, opts = {}, parent = book) => {
    const pivot = group(parent);
    const m = mk(geoPlane(w, h, "bottom"), paperMat(map, { alpha: true, ...opts }));
    pivot.add(m);
    return { pivot, mesh: m };
  };

  // ----- Beat 2: Midground waves, neon speed arch, and 3x / 60% standee badges
  O.waves = standee(BW, BW * 280 / 2048, tex(A.drawWaves())).pivot;
  O.waves.position.set(0, FLOOR_Y, 0.34);

  O.arch = standee(BW * 0.76, BW * 0.76 * 860 / 1800, tex(A.drawSpeedArch())).pivot;
  O.arch.position.set(0, FLOOR_Y, 0.72);

  O.badges = [0, 1].map((i) => {
    const b = standee(1.52, 1.52 * 310 / 580, tex(A.drawSpeedBadge(i))).pivot;
    b.position.set(i === 0 ? -1.86 : 1.86, FLOOR_Y, 1.08);
    b.rotation.y = i === 0 ? 0.15 : -0.15;
    return b;
  });

  // ----- Beat 3 & 4: 4-panel zig-zag 1M Context Accordion with 6-slat Neon flip!
  const acc = group(book);
  acc.position.set(0, FLOOR_Y, ACC_Z0);
  O.acc = acc;
  O.panels = [];
  for (let i = 0; i < 4; i++) {
    const hinge = group(acc);
    const body = group(hinge);
    const frame = mk(geoPlane(L, PH, "leftBottom"), paperMat(tex(A.drawPanelFrame(i)), { alpha: true }));
    body.add(frame);

    const inkTex = tex(A.drawShot(i, "ink", 916, 564));
    const neonTex = tex(A.drawShot(i, "neon", 916, 564));
    const card = mk(geoPlane(PIC_W, PIC_H), paperMat(inkTex), { cast: false });
    card.position.set(PIC_X, PIC_Y, 0.006);
    body.add(card);

    const slats = [];
    const SW = PIC_W / 6;
    for (let k = 0; k < 6; k++) {
      const s = group(body);
      s.position.set(PIC_X - PIC_W / 2 + SW * (k + 0.5), PIC_Y, 0.009);
      const mkFace = (map, back) => {
        const g = new THREE.PlaneGeometry(SW, PIC_H);
        const uv = g.attributes.uv;
        for (let q = 0; q < uv.count; q++) uv.setX(q, (k + uv.getX(q)) / 6);
        if (back) g.rotateY(Math.PI);
        const mat = new THREE.MeshStandardMaterial({
          map,
          roughness: back ? 0.65 : 0.9,
          side: THREE.FrontSide,
          emissive: back ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
          emissiveMap: back ? map : null,
          emissiveIntensity: back ? 0.62 : 0,
        });
        return mk(g, mat, { cast: false });
      };
      s.add(mkFace(inkTex, false), mkFace(neonTex, true));
      slats.push(s);
    }

    const nbTex = tex(A.drawNeonBadge(i));
    const neonBadge = mk(
      geoPlane(0.84, 0.84 * 160 / 520, "bottom"),
      paperMat(nbTex, { alpha: true, emissive: 0xffffff, emissiveMap: nbTex, emissiveIntensity: 0.34 })
    );
    neonBadge.position.set(PIC_X, PH - 0.015, 0.015);
    body.add(neonBadge);
    O.panels.push({ hinge, body, frame, card, slats, neonBadge });
  }

  // Four cut-paper standee props in front of accordion panels
  O.props = [0, 1, 2, 3].map((i) => {
    const p = standee(0.84, 0.67, tex(A.drawProp(i))).pivot;
    p.position.set(PANEL_CX[i], FLOOR_Y, 2.38 + (i % 2 ? -0.06 : 0.05));
    return p;
  });

  // Playhead neon spark hopping across the 4 flipped panels
  O.playSpark = mk(
    geoPlane(0.42, 0.42),
    new THREE.MeshBasicMaterial({ map: tex(A.drawPlaySpark()), transparent: true, side: THREE.DoubleSide }),
    { cast: false, receive: false }
  );
  book.add(O.playSpark);

  // ----- Beat 4 & 5: Hero Centerpiece Gemini Four-Point Star Paper Lantern + Crowning Title Banner!
  const starTex = tex(A.drawStarLantern(1024, 1024, false));
  const starEmissive = tex(A.drawStarLantern(1024, 1024, true));
  const starObj = standee(2.18, 2.18, starTex, {
    emissive: 0xffffff,
    emissiveMap: starEmissive,
    emissiveIntensity: 0.0,
    rough: 0.72,
  });
  starObj.pivot.position.set(0, FLOOR_Y + 0.56, 1.02);
  O.star = starObj.pivot;
  O.starMat = starObj.mesh.material;

  const banTex = tex(A.drawHeroBanner(1480, 390, false));
  const banEmissive = tex(A.drawHeroBanner(1480, 390, true));
  const banObj = standee(3.04, 3.04 * 390 / 1480, banTex, {
    emissive: 0xffffff,
    emissiveMap: banEmissive,
    emissiveIntensity: 0.0,
    rough: 0.72,
  });
  banObj.pivot.position.set(0, FLOOR_Y + 2.71, 0.56);
  O.banner = banObj.pivot;
  O.bannerMat = banObj.mesh.material;

  // Floating cut-paper neon sparkles around the hero lantern (cleanly spaced from banner!)
  const spCols = [A.C.neonCyan, A.C.neonMagenta, A.C.neonGold, A.C.neonViolet, A.C.neonCyan, A.C.neonGold];
  const spCoords = [
    [-2.08, 2.22, 0.95], [2.08, 2.26, 0.95], [-1.96, 2.98, 0.68],
    [1.96, 2.96, 0.68], [-2.28, 1.52, 1.38], [2.28, 1.56, 1.36],
  ];
  O.sparkles = spCoords.map((pos, i) => {
    const m = mk(
      geoPlane(0.32 + (i % 2) * 0.08, 0.32 + (i % 2) * 0.08),
      new THREE.MeshBasicMaterial({ map: tex(A.drawSparkle(spCols[i])), transparent: true, side: THREE.DoubleSide }),
      { cast: false, receive: false }
    );
    m.userData.home = pos;
    book.add(m);
    return m;
  });

  // ----- Three Pull-Tabs + Stand-Up Tags + Checkmarks
  const checkTex = tex(A.drawCheck());
  O.tabs = A.K.map((col, i) => {
    const pivot = group(book);
    const slide = group(pivot);
    const strip = mk(
      new THREE.PlaneGeometry(0.42, TAB_LEN).rotateX(-HP).translate(0, 0, TAB_LEN / 2),
      paperMat(tex(A.drawTab(i)))
    );
    slide.add(strip);
    const tagPivot = group(slide);
    tagPivot.position.z = TAB_LEN - 0.02;
    const tag = mk(geoPlane(1.42, 1.42 * 320 / 768, "bottom"), paperMat(tex(A.drawTag(i)), { alpha: true }));
    tagPivot.add(tag);
    const check = mk(geoPlane(0.34, 0.34), paperMat(checkTex, { alpha: true }), { cast: false });
    check.position.set(0.58, 0.53, 0.015);
    tagPivot.add(check);
    return { pivot, slide, tagPivot, check };
  });

  renderer.compile(scene, camera);
}

// ================================================================= keyframe tracks
const TR = {};
function buildTracks() {
  TR.cover = tr([
    [0, 0],
    [T.bookOpen, 0],
    [T.bookOpen + 0.52, 1.07, E.out],
    [T.bookOpen + 0.74, 1.0],
  ]);
  TR.scroll = tr([[T.scroll[0], 0], [T.scroll[1], 1, E.out]]);
  const popUp = (t0, dur = 0.28) => tr([[t0, 0], [t0 + dur, 1, E.back]]);

  TR.waves = popUp(T.waves, 0.30);
  TR.arch = popUp(T.arch, 0.34);
  TR.badges = [0, 1].map((i) => tr([
    [T.speedBadges + i * T.badgeStep, 0],
    [T.speedBadges + i * T.badgeStep + 0.28, 1, E.back],
    [T.accRise - 0.14, 1],
    [T.accRise + 0.08, 0, E.in],
  ]));

  TR.accRise = tr([[T.accRise, 0], [T.accRise + 0.22, 1, E.out]]);
  TR.alpha = tr([[T.accOpen[0], ALPHA_SHUT], [T.accOpen[1], ALPHA_OPEN, E.inOut]]);
  TR.eraCard = [0, 1, 2, 3].map((i) => {
    const t0 = T.eraIn + i * T.eraStep;
    return tr([[t0, 0.95], [t0 + 0.18, 0, E.in], [t0 + 0.23, 0.035, E.out], [t0 + 0.28, 0, E.in]]);
  });
  TR.props = [0, 1, 2, 3].map((i) => popUp(T.eraIn + i * T.eraStep + 0.06, 0.28));

  TR.slat = [0, 1, 2, 3].map((i) =>
    [0, 1, 2, 3, 4, 5].map((k) => {
      const t0 = T.slats + i * T.slatStep + k * T.slatLag;
      return tr([[t0, 0], [t0 + T.slatDur, Math.PI, E.inOut]]);
    })
  );
  TR.neonBadge = [0, 1, 2, 3].map((i) => popUp(T.slats + i * T.slatStep + 0.24, 0.22));

  TR.star = popUp(T.starRise, 0.38);
  TR.neon = tr([[T.neonOn[0], 0], [T.neonOn[1], 1, E.out]]);
  TR.banner = popUp(T.bannerRise, 0.34);
  TR.sparkles = [0, 1, 2, 3, 4, 5].map((i) => popUp(T.sparkles + i * 0.06, 0.26));
  TR.spot = tr([[T.spot[0], 0], [T.spot[1], 1, E.inOut]]);

  TR.tabs = [0, 1, 2].map((i) => {
    const o = T.tabsOut + i * T.tabStep;
    return {
      slide: tr([
        [0, -1.08],
        [o, -1.08],
        [o + 0.26, 0, E.out],
        [T.pull[i], 0],
        [T.pull[i] + 0.22, PULL, E.out],
      ]),
      yaw: tr([
        [T.fan + i * 0.04, 0],
        [T.fan + i * 0.04 + 0.36, (i - 1) * FAN, E.back],
      ]),
      y: tr([
        [0, 0.10],
        [T.bookOpen, 0.10],
        [T.bookOpen + 0.14, 0.056],
      ]),
      tilt: tr([
        [0, -HP],
        [T.tagsUp + i * T.tagStep, -HP],
        [T.tagsUp + i * T.tagStep + 0.26, TAG_TILT, E.back],
      ]),
      check: tr([
        [T.checks + i * T.checkStep, 0],
        [T.checks + i * T.checkStep + 0.20, 1, E.back],
      ]),
    };
  });

  // Playhead rhythm hits
  const hits = [];
  let tt = T.play;
  for (const d of T.dwell) { hits.push(tt); tt += d; }
  TR.hits = hits;
  TR.hitEnd = tt;
}

function rise(pivot, v) {
  pivot.rotation.set(-HP * (1 - v), 0, 0);
  pivot.visible = v > 0.004;
}

// ================================================================= pose captions (torn paper-strip style!)
const capEls = CUES.map((c) => ({ cue: c, el: document.getElementById(`cap-${c.n}`) }));
function updateCaptions(t) {
  let state = "";
  for (const { cue, el } of capEls) {
    if (!el) continue;
    const inDur = 0.22, outDur = 0.14;
    if (t < cue.start || t > cue.end) {
      el.style.opacity = "0";
      continue;
    }
    let op = 1, dy = 0, sc = 1;
    if (t < cue.start + inDur) {
      const u = E.out(clamp((t - cue.start) / inDur, 0, 1));
      op = u;
      dy = (1 - u) * 16;
      sc = 0.95 + 0.05 * u;
    } else if (t > cue.end - outDur) {
      op = E.in(clamp((cue.end - t) / outDur, 0, 1));
    }
    el.style.opacity = op.toFixed(3);
    el.style.transform = `translateY(${dy.toFixed(1)}px) scale(${sc.toFixed(3)}) rotate(${el.dataset.rot}deg)`;
    state += `${cue.n}:${op.toFixed(2)},`;
  }
  return state;
}

// ================================================================= pose the 3D world
const _v = new THREE.Vector3();
function update(t, fr) {
  const a = TR.cover(t);
  O.cover.position.set(0, PIV_Y, 0);
  O.cover.rotation.set(-a * HP, 0, 0);
  jit(O.cover, 901, fr, a > 0.02 && a < 0.98 ? 0.004 : 0.0008, 0.002);
  O.block.visible = a < 0.45;
  const open = a > 0.55;

  // Backdrop scroll + spinning roller + beacon beam
  const h = TR.scroll(t);
  O.scroll.visible = h > 0.002;
  O.scroll.scale.y = Math.max(0.002, h);
  O.worldTex.repeat.set(1, Math.max(0.002, h));
  O.worldTex.offset.set(0, 1 - Math.max(0.002, h));
  O.roller.visible = h > 0.002;
  O.roller.position.set(0, BD * (1 - h) + 0.02, 0.085);
  O.roller.rotation.x = (BD * h) / 0.075;
  O.beam.visible = h > 0.3 && t >= T.beam && a > 0.7;
  O.beam.scale.x = Math.cos(Math.max(0, t - T.beam) * 2.4) * (0.86 + 0.14 * srnd(902, fr));

  // Beat 2 standees (waves, speed arch, 3x / 60% badges)
  rise(O.waves, TR.waves(t) * (open ? 1 : 0));
  rise(O.arch, TR.arch(t) * (open ? 1 : 0));
  O.badges.forEach((b, i) => {
    const v = TR.badges[i](t) * (open ? 1 : 0);
    b.visible = v > 0.004;
    b.rotation.set(-HP * (1 - v), i === 0 ? 0.18 : -0.18, 0);
    jit(b, 905 + i, fr, 0.0015);
  });

  // Beat 3 & 4: 4-panel 1M context accordion
  const accR = TR.accRise(t) * (open ? 1 : 0);
  O.acc.visible = t >= T.accRise && accR > 0.004;
  O.acc.rotation.x = -HP * (1 - accR);
  const ch = chain(TR.alpha(t));
  O.panels.forEach((p, i) => {
    p.hinge.position.set(ch.pts[i][0], 0, ch.pts[i][1]);
    p.hinge.rotation.set(0, ch.yaws[i], 0);
    jit(p.hinge, 910 + i, fr, 0.002, 0.004);

    // Beat 4 playhead punch
    let punch = 0;
    TR.hits.forEach((ht, k) => {
      if (k === i && t >= ht) punch = Math.max(punch, Math.exp(-(t - ht) / 0.11) * (t - ht < 0.38 ? 1 : 0));
    });
    p.body.position.z = 0.075 * punch;
    p.body.scale.setScalar(1 + 0.055 * punch);

    const t0 = T.eraIn + i * T.eraStep;
    p.card.visible = within(t, t0, t0 + 0.28);
    p.card.position.y = PIC_Y + TR.eraCard[i](t);
    const showSlats = t >= t0 + 0.28;
    p.slats.forEach((s, k) => {
      s.visible = showSlats;
      s.rotation.y = TR.slat[i][k](t);
    });
    const nb = TR.neonBadge[i](t);
    p.neonBadge.visible = nb > 0.01;
    p.neonBadge.scale.setScalar(Math.max(0.001, nb));
  });

  // Props
  O.props.forEach((p, i) => {
    p.position.set(PANEL_CX[i], FLOOR_Y, 2.38 + (i % 2 ? -0.06 : 0.05));
    rise(p, TR.props[i](t) * (open ? 1 : 0));
    jit(p, 920 + i, fr, 0.0015);
  });

  // Playhead spark hopping over panels
  O.playSpark.visible = open && t >= T.play - 0.12 && t < TR.hitEnd + 0.22;
  if (O.playSpark.visible) {
    let j = 0, since = 1;
    TR.hits.forEach((ht, k) => { if (t >= ht) { j = k; since = t - ht; } });
    const from = Math.max(0, j - 1), u = clamp(since / 0.11, 0, 1);
    const xa = PANEL_CX[from], xb = PANEL_CX[j];
    O.playSpark.position.set(lerp(xa, xb, E.out(u)), FLOOR_Y + PH + 0.36 + 0.20 * Math.sin(Math.PI * u), ACC_Z0 + 0.28);
    O.playSpark.rotation.z = (fr % 6) * 0.25;
  }

  // Hero Gemini Star Lantern + Crowning Banner + Sparkles
  const starV = TR.star(t) * (open ? 1 : 0);
  O.star.position.set(0, FLOOR_Y + 0.56, 1.02);
  rise(O.star, starV);
  jit(O.star, 933, fr, 0.002);

  const neon = TR.neon(t);
  const pulse = 1 + 0.08 * Math.sin(t * 5.2) + 0.04 * srnd(934, fr);
  O.starMat.emissiveIntensity = neon * 1.15 * pulse;

  const banV = TR.banner(t) * (open ? 1 : 0);
  O.banner.position.set(0, FLOOR_Y + 2.71, 0.56);
  rise(O.banner, banV);
  O.bannerMat.emissiveIntensity = neon * 1.05 * pulse;
  jit(O.banner, 935, fr, 0.0012);

  O.sparkles.forEach((m, i) => {
    const sv = TR.sparkles[i](t) * (open ? 1 : 0);
    m.visible = sv > 0.01;
    if (!m.visible) return;
    const [hx, hy, hz] = m.userData.home;
    const bob = Math.sin(t * 3.1 + i * 1.3) * 0.09;
    m.position.set(hx, hy + bob, hz);
    m.scale.setScalar(Math.max(0.001, sv * (0.88 + 0.16 * Math.sin(t * 4.5 + i))));
    m.rotation.z = Math.sin(t * 2.2 + i) * 0.28;
    jit(m, 940 + i, fr, 0.005);
  });

  // Real Three.js Neon PointLights flare!
  const ambientNeon = Math.max(neon, TR.waves(t) * 0.18);
  O.neonCyan.intensity = ambientNeon * 4.4 * pulse;
  O.neonMag.intensity = neon * 3.8 * pulse;
  O.neonCore.intensity = neon * 2.8 * pulse;

  // Pull-tabs + tags + checkmarks
  O.tabs.forEach((tb, i) => {
    const Ti = TR.tabs[i];
    const s = Ti.slide(t);
    tb.pivot.visible = s > -1.04;
    tb.pivot.position.set(TAB_X[i], Ti.y(t), TAB_Z);
    tb.pivot.rotation.set(0, Ti.yaw(t), 0);
    tb.slide.position.set(0, 0, s);
    tb.slide.rotation.set(0, 0, 0);
    const tilt = Ti.tilt(t);
    tb.tagPivot.visible = tilt > -HP + 0.02;
    tb.tagPivot.rotation.x = tilt;
    const c = Ti.check(t);
    tb.check.visible = c > 0.01;
    tb.check.scale.setScalar(Math.max(0.001, c));
    const pulling = within(t, T.pull[i] - 0.02, T.pull[i] + 0.30);
    jit(tb.slide, 960 + i, fr, pulling ? 0.01 : 0.001, pulling ? 0.01 : 0.001);
  });

  // ----- Camera (stop-motion stepped rig) + Post-pass uniforms
  let k = 1;
  while (k < SHOTS.length - 1 && t >= SHOTS[k].t) k++;
  const s0 = SHOTS[k - 1], s1 = SHOTS[k];
  const u = E.sine(clamp((t - s0.t) / Math.max(1e-6, s1.t - s0.t), 0, 1));
  const tgt = s0.tgt.map((v, i) => lerp(v, s1.tgt[i], u));
  const dist = lerp(s0.dist, s1.dist, u);
  const el = lerp(s0.elev, s1.elev, u) * DEG;
  const az = lerp(s0.azim, s1.azim, u) * DEG;

  camera.position.set(
    tgt[0] + dist * Math.cos(el) * Math.sin(az),
    tgt[1] + dist * Math.sin(el),
    tgt[2] + dist * Math.cos(el) * Math.cos(az)
  );
  camera.lookAt(tgt[0], tgt[1], tgt[2]);
  camera.updateMatrixWorld();

  const U = post.uniforms;
  U.focusDist.value = dist;
  U.focusRange.value = dist < 7.5 ? 4.4 : 6.2;
  U.maxBlur.value = dist < 7.5 ? 2.4 : 2.1;
  U.seed.value = fr % 113;
  U.boil.value = 0.36 * VARS.boil;
  U.grain.value = 0.026 * VARS.matter;
  U.flicker.value = 1 + srnd(972, fr) * 0.008 * VARS.flicker;
  // Keep overhead key spot bright and radiant all the way through the Neon finale (never darken!)
  O.key.intensity = O.keyBase * lerp(1.0, 1.06, neon) * (1 + srnd(973, fr) * 0.012 * VARS.flicker);
  U.exposure.value = lerp(1.06, 1.15, neon);
  U.vignette.value = lerp(0.46, 0.34, neon);
  U.warmth.value = lerp(0.28, 0.12, neon);
  U.glow.value = neon * 0.92;

  const spot = TR.spot(t);
  if (spot > 0) {
    _v.set(0, 1.30, 1.25).project(camera);
    U.spot.value.set((_v.x + 1) / 2, (_v.y + 1) / 2, spot);
  } else {
    U.spot.value.set(0.5, 0.5, 0);
  }
}

// ================================================================= smooth 30fps seek API with tactile 12fps craft texture
let ready = false;
function renderAt(time) {
  if (!ready) return "";
  const clamped = Math.max(0, time);
  const capKey = updateCaptions(clamped);
  const { frame } = frameAt(clamped); // 12fps tactile grain/boil/micro-jitter clock
  update(clamped, frame);             // continuous 30fps smooth camera & animation!
  post.render(scene, camera);
  return `${clamped.toFixed(4)}|${capKey}`;
}

window.__seek = renderAt;
window.__readyPromise = build().then(() => {
  buildTracks();
  ready = true;
  renderAt(0);
  window.__isReady = true;
  return true;
});

// Interactive preview playback when opened directly in a browser
const params = new URLSearchParams(window.location.search);
if (params.get("capture") !== "1") {
  window.__readyPromise.then(() => {
    let startTs = null;
    function tick(ts) {
      if (startTs === null) startTs = ts;
      const elapsed = ((ts - startTs) / 1000) % 16.0;
      renderAt(elapsed);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}
