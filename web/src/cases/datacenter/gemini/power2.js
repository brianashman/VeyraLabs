// From Gemini's power-room2.html, the machines only; the viewer is left out.
import * as THREE from 'three'


// ============================================================
// PALETTE (no color clamp; every color >= #2a3038)
// ============================================================
const PALETTE = {
  charcoal:    0x2a3038,
  slateDark:   0x98a2ad,
  slate:       0xaab3bd,
  slateMid:    0xbcc4cd,
  slateLight:  0x6c7a89,
  steel:       0x8896a4,
  silver:      0xb6c0ca,
  offWhite:    0xd8dde3,
  cream:       0xe0dbd0,
  plasticDk:   0x3a414a,
  plasticLt:   0xcfd4da,
  wearTan:     0x9e8b76,
  blue:        0x3a70a8,
  blueLt:      0x62a0dc,
  cyan:        0x4ca8b8,
  yellow:      0xd4a63a,
  amber:       0xdc8c2c,
  orange:      0xcc6432,
  red:         0xb83c3c,
  green:       0x3c945c,
  brass:       0xb89a56,
  copper:      0xb86f42,
  engineGreen: 0x467262,
  glassTint:   0x7aa0b8,
  rubber:      0x2d333b
};

// ============================================================
// SHARED HELPERS
// ============================================================
const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

function makeMat(color, roughness = 0.6, metalness = 0.2, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

let SHARED_MATS = null;
function getSharedMaterials() {
  if (SHARED_MATS) return SHARED_MATS;
  SHARED_MATS = {
    darkMetal:   makeMat(PALETTE.slateDark, 0.55, 0.55),
    slate:       makeMat(PALETTE.slate, 0.52, 0.5),
    midMetal:    makeMat(PALETTE.slateMid, 0.48, 0.6),
    lightMetal:  makeMat(PALETTE.steel, 0.42, 0.7),
    silver:      makeMat(PALETTE.silver, 0.35, 0.8),
    charcoal:    makeMat(PALETTE.charcoal, 0.65, 0.25),
    plasticDk:   makeMat(PALETTE.plasticDk, 0.6, 0.08),
    plasticLt:   makeMat(PALETTE.plasticLt, 0.55, 0.05),
    offWhite:    makeMat(PALETTE.offWhite, 0.55, 0.05),
    cream:       makeMat(PALETTE.cream, 0.65, 0.04),
    rubber:      makeMat(PALETTE.rubber, 0.85, 0.02),
    wearTan:     makeMat(PALETTE.wearTan, 0.82, 0.1),
    blue:        makeMat(PALETTE.blue, 0.5, 0.15),
    cyan:        makeMat(PALETTE.cyan, 0.45, 0.18),
    yellow:      makeMat(PALETTE.yellow, 0.5, 0.15),
    amber:       makeMat(PALETTE.amber, 0.5, 0.15),
    orange:      makeMat(PALETTE.orange, 0.52, 0.12),
    red:         makeMat(PALETTE.red, 0.48, 0.12),
    green:       makeMat(PALETTE.green, 0.5, 0.15),
    brass:       makeMat(PALETTE.brass, 0.38, 0.78),
    copper:      makeMat(PALETTE.copper, 0.36, 0.82),
    engineGreen: makeMat(PALETTE.engineGreen, 0.52, 0.35),
    glass:       makeMat(PALETTE.glassTint, 0.18, 0.1, { transparent: true, opacity: 0.32, depthWrite: false })
  };
  return SHARED_MATS;
}

function mergeGeos(geometries) {
  let totalVerts = 0;
  const processed = geometries.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    totalVerts += g.attributes.position.count;
    return g;
  });
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let offset = 0;
  for (const g of processed) {
    pos.set(g.attributes.position.array, offset * 3);
    norm.set(g.attributes.normal.array, offset * 3);
    uv.set(g.attributes.uv.array, offset * 2);
    offset += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

class StaticBatcher {
  constructor() { this.buckets = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    g.applyMatrix4(m);
    if (!this.buckets.has(mat)) this.buckets.set(mat, []);
    this.buckets.get(mat).push(g);
    geo.dispose();
  }
  box(w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
  }
  cyl(rt, rb, h, seg, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rx, ry, rz);
  }
  screw(x, y, z, axis = 'z', r = 0.008, h = 0.008, mat = null) {
    const m = mat || getSharedMaterials().silver;
    if (axis === 'z') this.cyl(r, r, h, 6, m, x, y, z, Math.PI / 2, 0, 0);
    else if (axis === 'x') this.cyl(r, r, h, 6, m, x, y, z, 0, 0, Math.PI / 2);
    else this.cyl(r, r, h, 6, m, x, y, z, 0, 0, 0);
  }
  louvers(cx, cy, cz, w, h, count, depth, mat, axis = 'z') {
    const step = h / Math.max(1, count);
    for (let i = 0; i < count; i++) {
      const ly = cy - h / 2 + step * (i + 0.5);
      if (axis === 'z') this.box(w, step * 0.42, depth, mat, cx, ly, cz, 0.32, 0, 0);
      else this.box(depth, step * 0.42, w, mat, cx, ly, cz, 0, 0, 0.32);
    }
  }
  build(parent, namePrefix = 'static') {
    let i = 0;
    for (const [mat, geos] of this.buckets.entries()) {
      const mesh = new THREE.Mesh(mergeGeos(geos), mat);
      mesh.name = `${namePrefix}_${i++}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
}

function makeCanvasLabel(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return { canvas: c, ctx, tex, redraw: (fn) => { fn(ctx, w, h); tex.needsUpdate = true; } };
}

function makeLabelMesh(wM, hM, canvasInfo, emissive = false) {
  const mat = emissive
    ? new THREE.MeshStandardMaterial({
        map: canvasInfo.tex,
        emissiveMap: canvasInfo.tex,
        emissive: 0xffffff,
        emissiveIntensity: 0.72,
        roughness: 0.32,
        metalness: 0.05
      })
    : new THREE.MeshStandardMaterial({
        map: canvasInfo.tex,
        roughness: 0.65,
        metalness: 0.04
      });
  return new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
}

function makeWarningLabel(wM, hM, title = 'DANGER', sub = 'HIGH VOLTAGE') {
  const info = makeCanvasLabel(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e0dbd0'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b83c3c'; ctx.fillRect(8, 8, w - 16, 52);
    ctx.strokeStyle = '#2a3038'; ctx.lineWidth = 5; ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#f0f4f8'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(title, w / 2, 46);
    ctx.fillStyle = '#2a3038'; ctx.font = 'bold 26px sans-serif';
    ctx.fillText(sub, w / 2, 98);
  });
  return makeLabelMesh(wM, hM, info, false);
}

function makeAssetTag(code) {
  const info = makeCanvasLabel(192, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#2a3038'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'center';
    ctx.fillText(code, w / 2, 41);
  });
  return { info, mesh: makeLabelMesh(0.16, 0.052, info, false) };
}

function makeLED(radius = 0.014, color = PALETTE.green) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.9,
    roughness: 0.28,
    metalness: 0.1
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.01, 10), mat);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

function setLED(mesh, color, intensity) {
  mesh.material.color.setHex(color);
  mesh.material.emissive.setHex(color);
  mesh.material.emissiveIntensity = intensity;
}

function makeMover(object, kind, axis, from, to) {
  let val = 0;
  const apply = (v) => {
    val = clamp01(v);
    const x = from + (to - from) * val;
    if (kind === 'hinge' || kind === 'turn') {
      object.rotation[axis] = x;
    } else if (kind === 'slide') {
      object.position[axis] = x;
    }
  };
  apply(0);
  return { object, kind, axis, from, to, set: apply, value: () => val };
}

function countTriangles(obj) {
  let tris = 0;
  obj.traverse((c) => {
    if (c.isMesh && c.geometry) {
      const g = c.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    }
  });
  return Math.round(tris);
}

// ============================================================
// 1. MAIN SWITCHBOARD (3 bays, rack-out breakers, meters)
// ============================================================
export function createMainSwitchboard(THREE, options = {}) {
  const mats = getSharedMaterials();
  const root = new THREE.Group();
  root.name = 'main_switchboard';
  const batch = new StaticBatcher();
  const parts = [];
  const movers = {};

  const bayW = 0.88, W = bayW * 3, H = 2.20, D = 0.92;
  const plinthH = 0.12;

  // Plinth & anchor bolts
  batch.box(W + 0.02, plinthH, D + 0.02, mats.charcoal, 0, plinthH / 2, 0);
  for (const sx of [-W / 2 + 0.12, -bayW / 2, bayW / 2, W / 2 - 0.12]) {
    batch.screw(sx, plinthH + 0.008, D / 2 + 0.008, 'z', 0.01, 0.01);
  }

  // Hollow main enclosure: back, top, bottom, outer sides, bay dividers
  batch.box(W, H - plinthH, 0.04, mats.darkMetal, 0, plinthH + (H - plinthH) / 2, -D / 2 + 0.02);
  batch.box(W, 0.04, D, mats.darkMetal, 0, H - 0.02, 0);
  batch.box(W, 0.035, D, mats.darkMetal, 0, plinthH + 0.0175, 0);
  for (let i = 0; i <= 3; i++) {
    const px = -W / 2 + i * bayW;
    batch.box(0.035, H - plinthH, D, i === 0 || i === 3 ? mats.midMetal : mats.darkMetal, px, plinthH + (H - plinthH) / 2, 0);
  }

  // Top cable gland entries & rear exhaust vent
  for (let b = 0; b < 3; b++) {
    const bx = (b - 1) * bayW;
    for (let g = 0; g < 3; g++) {
      batch.cyl(0.038, 0.042, 0.06, 8, mats.brass, bx - 0.18 + g * 0.18, H + 0.03, -0.14);
      batch.cyl(0.028, 0.028, 0.08, 8, mats.rubber, bx - 0.18 + g * 0.18, H + 0.09, -0.14);
    }
    // Slight wear kickplate strip
    batch.box(bayW - 0.06, 0.06, 0.01, mats.wearTan, bx, plinthH + 0.04, D / 2 + 0.006);
    // Horizontal divider shelves (meter compartment top, breaker bay mid, busway bottom)
    batch.box(bayW - 0.04, 0.03, D - 0.08, mats.slate, bx, 1.56, 0);
    batch.box(bayW - 0.04, 0.03, D - 0.08, mats.slate, bx, 0.62, 0);
    // Upper meter panel faceplate
    batch.box(bayW - 0.06, 0.56, 0.025, mats.midMetal, bx, 1.86, D / 2 - 0.02);
    // Meter panel corner screws
    for (const sx of [-0.36, 0.36]) {
      for (const sy of [1.62, 2.10]) batch.screw(bx + sx, sy, D / 2 + 0.002, 'z', 0.008, 0.01);
    }
    // Lower cable access cover + louvers
    batch.box(bayW - 0.06, 0.44, 0.025, mats.midMetal, bx, 0.37, D / 2 - 0.02);
    batch.louvers(bx, 0.37, D / 2 + 0.002, 0.54, 0.24, 5, 0.018, mats.charcoal, 'z');
    // Internal 3-phase copper busbars visible when breaker racks out
    for (let p = 0; p < 3; p++) {
      batch.box(0.045, 0.64, 0.018, mats.copper, bx - 0.16 + p * 0.16, 1.09, -0.22);
      batch.cyl(0.022, 0.022, 0.10, 8, mats.red, bx - 0.16 + p * 0.16, 1.25, -0.17, Math.PI / 2, 0, 0);
    }
    // Fixed breaker rails inside each bay
    for (const rx of [-0.34, 0.34]) {
      batch.box(0.03, 0.045, 0.72, mats.silver, bx + rx, 0.74, 0.04);
      batch.box(0.03, 0.045, 0.72, mats.silver, bx + rx, 1.32, 0.04);
    }
    // Hinge knuckles on left side of each breaker compartment
    for (const hy of [0.76, 1.40]) {
      batch.cyl(0.014, 0.014, 0.06, 8, mats.silver, bx - bayW / 2 + 0.03, hy, D / 2 + 0.005);
    }
  }

  // Side louvers
  batch.louvers(-W / 2 - 0.005, 1.15, 0, 0.48, 0.55, 6, 0.02, mats.charcoal, 'x');
  batch.louvers(W / 2 + 0.005, 1.15, 0, 0.48, 0.55, 6, 0.02, mats.charcoal, 'x');

  batch.build(root, 'msb_static');

  // Dynamic elements per bay: meter display, LEDs, rack-out breaker, hinged cover door
  const meters = [];
  const meterTexts = ['480V  620A', '480V  410A', '480V  385A'];
  const bayTitles = ['MAIN FEED 1', 'TIE BREAKER', 'MAIN FEED 2'];
  const leds = [];

  for (let b = 0; b < 3; b++) {
    const bx = (b - 1) * bayW;
    // Digital meter canvas
    const mInfo = makeCanvasLabel(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#62a0dc'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#a9c8e8'; ctx.font = 'bold 20px monospace'; ctx.fillText(bayTitles[b], 16, 36);
      ctx.fillStyle = '#6ee098'; ctx.font = 'bold 30px monospace'; ctx.fillText(meterTexts[b], 16, 86);
    });
    const mMesh = makeLabelMesh(0.32, 0.16, mInfo, true);
    mMesh.position.set(bx - 0.14, 1.86, D / 2 + 0.002);
    root.add(mMesh);
    meters.push({ info: mInfo, mesh: mMesh, text: meterTexts[b] });

    // Status LEDs (Run / Warn / Fault)
    const lRun = makeLED(0.015, PALETTE.green);
    lRun.position.set(bx + 0.16, 1.94, D / 2 + 0.002);
    const lWarn = makeLED(0.015, PALETTE.amber);
    lWarn.position.set(bx + 0.22, 1.94, D / 2 + 0.002);
    const lFlt = makeLED(0.015, PALETTE.red);
    lFlt.position.set(bx + 0.28, 1.94, D / 2 + 0.002);
    root.add(lRun, lWarn, lFlt);
    leds.push({ lRun, lWarn, lFlt });

    // Rack-out large ACB breaker on rails
    const brk = new THREE.Group();
    brk.name = `breaker${b + 1}`;
    const brkBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.44), mats.darkMetal);
    const brkFace = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.50, 0.06), mats.plasticDk);
    brkFace.position.set(0, 0, 0.23);
    const brkCharge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.08), mats.yellow);
    brkCharge.position.set(0.16, -0.05, 0.28);
    brkCharge.rotation.x = 0.25;
    const brkTrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 10), mats.red);
    brkTrip.rotation.x = Math.PI / 2;
    brkTrip.position.set(-0.14, 0.12, 0.27);
    const brkClose = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 10), mats.green);
    brkClose.rotation.x = Math.PI / 2;
    brkClose.position.set(-0.04, 0.12, 0.27);
    const brkRailL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.48), mats.lightMetal);
    brkRailL.position.set(-0.325, -0.22, -0.02);
    const brkRailR = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.48), mats.lightMetal);
    brkRailR.position.set(0.325, -0.22, -0.02);
    const brkHandle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.04), mats.orange);
    brkHandle.position.set(0, -0.20, 0.28);
    brk.add(brkBody, brkFace, brkCharge, brkTrip, brkClose, brkRailL, brkRailR, brkHandle);
    brk.position.set(bx, 1.04, 0.06);
    root.add(brk);
    movers[`breaker${b + 1}`] = makeMover(brk, 'slide', 'z', 0.06, 0.42);
    parts.push({ name: `breaker${b + 1}`, object: brk });

    // Hinged front compartment door (with viewing window so breaker is visible closed)
    const dPivot = new THREE.Group();
    dPivot.name = `door${b + 1}`;
    dPivot.position.set(bx - bayW / 2 + 0.03, 0.65, D / 2 + 0.012);
    const dL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.88, 0.024), mats.midMetal);
    dL.position.set(0.055, 0.44, 0);
    const dR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.88, 0.024), mats.midMetal);
    dR.position.set(bayW - 0.17, 0.44, 0);
    const dT = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.28, 0.10, 0.024), mats.midMetal);
    dT.position.set((bayW - 0.06) / 2, 0.83, 0);
    const dB = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.28, 0.10, 0.024), mats.midMetal);
    dB.position.set((bayW - 0.06) / 2, 0.05, 0);
    const dGlass = new THREE.Mesh(new THREE.PlaneGeometry(bayW - 0.28, 0.68), mats.glass);
    dGlass.position.set((bayW - 0.06) / 2, 0.44, 0.004);
    const dHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.032), mats.silver);
    dHandle.position.set(bayW - 0.11, 0.44, 0.026);
    dPivot.add(dL, dR, dT, dB, dGlass, dHandle);
    root.add(dPivot);
    movers[`door${b + 1}`] = makeMover(dPivot, 'hinge', 'y', 0, -1.95);
    parts.push({ name: `door${b + 1}`, object: dPivot });
  }

  // Warning label & asset tag
  const warn = makeWarningLabel(0.24, 0.12, 'DANGER', '480V SWITCHBOARD');
  warn.position.set(-bayW + 0.18, 1.72, D / 2 + 0.003);
  root.add(warn);
  const tag = makeAssetTag('MSB-PR-01');
  tag.mesh.position.set(bayW + 0.22, 1.70, D / 2 + 0.003);
  root.add(tag.mesh);

  let state = 'normal';
  let elapsed = 0;

  function redrawMeters() {
    meters.forEach((m, b) => {
      m.info.redraw((ctx, w, h) => {
        ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
        if (state === 'off') {
          ctx.fillStyle = '#525d6b'; ctx.font = 'bold 28px monospace'; ctx.fillText('DE-ENERGIZED', 16, 74);
          return;
        }
        const border = state === 'fault' ? '#e06060' : state === 'warning' ? '#f0b84c' : '#62a0dc';
        const col = state === 'fault' ? '#f08080' : state === 'warning' ? '#f0c060' : '#6ee098';
        ctx.strokeStyle = border; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = '#d8dde3'; ctx.font = 'bold 20px monospace'; ctx.fillText(bayTitles[b], 16, 36);
        ctx.fillStyle = col; ctx.font = 'bold 30px monospace'; ctx.fillText(m.text.slice(0, 13), 16, 86);
        ctx.fillStyle = '#a9b5c4'; ctx.font = '18px monospace';
        ctx.fillText(state.toUpperCase(), 16, 114);
      });
    });
  }

  function setState(s) {
    state = s;
    redrawMeters();
  }

  root.userData = {
    states: ['normal', 'warning', 'fault', 'off'],
    movers,
    parts,
    setState,
    setText: (id, text) => {
      if (id === 'asset') {
        tag.info.redraw((ctx, w, h) => {
          ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
          ctx.fillStyle = '#2a3038'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'center';
          ctx.fillText(String(text).slice(0, 10), w / 2, 41);
        });
      } else {
        const idx = typeof id === 'number' ? id : /^meter([1-3])$/.test(id) ? Number(RegExp.$1) - 1 : 0;
        if (meters[idx]) { meters[idx].text = String(text); redrawMeters(); }
      }
    },
    update: (dt) => {
      elapsed += dt;
      const blink = Math.sin(elapsed * 6) > 0;
      leds.forEach((l) => {
        setLED(l.lRun, state === 'normal' ? PALETTE.green : PALETTE.charcoal, state === 'normal' ? 1.0 : 0.05);
        setLED(l.lWarn, state === 'warning' ? PALETTE.amber : PALETTE.charcoal, state === 'warning' && blink ? 1.1 : 0.05);
        setLED(l.lFlt, state === 'fault' ? PALETTE.red : PALETTE.charcoal, state === 'fault' && blink ? 1.2 : 0.05);
      });
    }
  };
  setState('normal');
  return root;
}

// ============================================================
// 2. AUTOMATIC TRANSFER SWITCH (utility / generator selector)
// ============================================================
export function createATS(THREE, options = {}) {
  const mats = getSharedMaterials();
  const root = new THREE.Group();
  root.name = 'automatic_transfer_switch';
  const batch = new StaticBatcher();
  const parts = [];
  const movers = {};

  const W = 0.96, H = 1.84, D = 0.56;
  const plinthH = 0.10;

  // Plinth & hollow enclosure
  batch.box(W + 0.02, plinthH, D + 0.02, mats.charcoal, 0, plinthH / 2, 0);
  batch.box(W, H - plinthH, 0.035, mats.darkMetal, 0, plinthH + (H - plinthH) / 2, -D / 2 + 0.0175);
  batch.box(W, 0.035, D, mats.darkMetal, 0, H - 0.0175, 0);
  batch.box(W, 0.035, D, mats.darkMetal, 0, plinthH + 0.0175, 0);
  batch.box(0.035, H - plinthH, D, mats.midMetal, -W / 2 + 0.0175, plinthH + (H - plinthH) / 2, 0);
  batch.box(0.035, H - plinthH, D, mats.midMetal, W / 2 - 0.0175, plinthH + (H - plinthH) / 2, 0);

  // Top conduit feeds: left = UTILITY (blue), right = GENERATOR (amber/orange)
  for (let i = 0; i < 2; i++) {
    batch.cyl(0.04, 0.044, 0.07, 8, mats.brass, -0.26 + i * 0.11, H + 0.035, -0.06);
    batch.cyl(0.03, 0.03, 0.14, 8, mats.blue, -0.26 + i * 0.11, H + 0.14, -0.06);
    batch.cyl(0.04, 0.044, 0.07, 8, mats.brass, 0.15 + i * 0.11, H + 0.035, -0.06);
    batch.cyl(0.03, 0.03, 0.14, 8, mats.orange, 0.15 + i * 0.11, H + 0.14, -0.06);
  }
  // Bottom load feed conduits
  for (let i = 0; i < 2; i++) {
    batch.cyl(0.038, 0.042, 0.06, 8, mats.brass, -0.08 + i * 0.16, 0.05, -0.10);
  }

  // Internal backplate & dual contactor blocks
  batch.box(W - 0.10, H - 0.24, 0.025, mats.silver, 0, plinthH + (H - plinthH) / 2, -0.14);
  // Utility contactor (left)
  batch.box(0.24, 0.34, 0.12, mats.plasticDk, -0.24, 1.18, -0.04);
  for (let c = 0; c < 3; c++) {
    batch.box(0.032, 0.38, 0.018, mats.copper, -0.31 + c * 0.07, 1.48, -0.06);
    batch.screw(-0.31 + c * 0.07, 1.32, 0.025, 'z', 0.01, 0.012, mats.brass);
  }
  // Generator contactor (right)
  batch.box(0.24, 0.34, 0.12, mats.plasticDk, 0.24, 1.18, -0.04);
  for (let c = 0; c < 3; c++) {
    batch.box(0.032, 0.38, 0.018, mats.copper, 0.17 + c * 0.07, 1.48, -0.06);
    batch.screw(0.17 + c * 0.07, 1.32, 0.025, 'z', 0.01, 0.012, mats.brass);
  }
  // Center transfer pivot hub & load busbars below
  batch.cyl(0.065, 0.07, 0.10, 12, mats.charcoal, 0, 0.88, -0.02, Math.PI / 2, 0, 0);
  for (let c = 0; c < 3; c++) {
    batch.box(0.036, 0.42, 0.02, mats.copper, -0.09 + c * 0.09, 0.56, -0.08);
  }
  // Outer cabinet vents & screws
  batch.louvers(-W / 2 - 0.004, 1.0, 0, 0.34, 0.42, 6, 0.016, mats.charcoal, 'x');
  batch.louvers(W / 2 + 0.004, 1.0, 0, 0.34, 0.42, 6, 0.016, mats.charcoal, 'x');
  for (const hy of [0.36, 0.96, 1.56]) {
    batch.cyl(0.015, 0.015, 0.07, 8, mats.silver, -W / 2 + 0.01, hy, D / 2 + 0.004);
  }
  // Decorative bolts along top/bottom trim
  for (let i = 0; i < 4; i++) {
    batch.screw(-0.36 + i * 0.24, H - 0.06, D / 2 + 0.002, 'z', 0.008, 0.01);
    batch.screw(-0.36 + i * 0.24, plinthH + 0.06, D / 2 + 0.002, 'z', 0.008, 0.01);
  }

  batch.build(root, 'ats_static');

  // Visible moving selector arm between Utility (left) and Generator (right)
  const selector = new THREE.Group();
  selector.name = 'selector';
  selector.position.set(0, 0.88, 0.05);
  const selBar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.40, 0.045), mats.yellow);
  selBar.position.set(0, 0.16, 0);
  const selGrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.07), mats.orange);
  selGrip.position.set(0, 0.33, 0.035);
  const selCap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10), mats.silver);
  selCap.rotation.x = Math.PI / 2;
  selector.add(selBar, selGrip, selCap);
  root.add(selector);
  // 0 = Utility (left, +0.62 rad), 0.5 = Center/Off (0), 1 = Generator (right, -0.62 rad)
  movers.selector = makeMover(selector, 'hinge', 'z', 0.62, -0.62);
  parts.push({ name: 'selector', object: selector });

  // Labels inside for UTILITY / GEN
  const utilLbl = makeCanvasLabel(128, 48, (ctx, w, h) => {
    ctx.fillStyle = '#3a70a8'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f0f4f8'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('UTILITY', w / 2, 33);
  });
  const utilMesh = makeLabelMesh(0.22, 0.08, utilLbl);
  utilMesh.position.set(-0.24, 1.44, 0.028);
  root.add(utilMesh);

  const genLbl = makeCanvasLabel(128, 48, (ctx, w, h) => {
    ctx.fillStyle = '#cc6432'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f0f4f8'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('GENERATOR', w / 2, 33);
  });
  const genMesh = makeLabelMesh(0.22, 0.08, genLbl);
  genMesh.position.set(0.24, 1.44, 0.028);
  root.add(genMesh);

  // Hinged front door with viewing window + controller LCD
  const doorPivot = new THREE.Group();
  doorPivot.name = 'door';
  doorPivot.position.set(-W / 2 + 0.02, plinthH + 0.02, D / 2 + 0.01);
  const dW = W - 0.04, dH = H - plinthH - 0.04;
  const dL = new THREE.Mesh(new THREE.BoxGeometry(0.11, dH, 0.026), mats.midMetal);
  dL.position.set(0.055, dH / 2, 0);
  const dR = new THREE.Mesh(new THREE.BoxGeometry(0.11, dH, 0.026), mats.midMetal);
  dR.position.set(dW - 0.11, dH / 2, 0);
  const dTop = new THREE.Mesh(new THREE.BoxGeometry(dW - 0.22, 0.44, 0.026), mats.midMetal);
  dTop.position.set(dW / 2, dH - 0.22, 0);
  const dBot = new THREE.Mesh(new THREE.BoxGeometry(dW - 0.22, 0.34, 0.026), mats.midMetal);
  dBot.position.set(dW / 2, 0.17, 0);
  const dGlass = new THREE.Mesh(new THREE.PlaneGeometry(dW - 0.22, dH - 0.78), mats.glass);
  dGlass.position.set(dW / 2, 0.34 + (dH - 0.78) / 2, 0.005);
  const dHandle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.036), mats.silver);
  dHandle.position.set(dW - 0.07, dH * 0.48, 0.028);

  const lcdInfo = makeCanvasLabel(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6ee098'; ctx.font = 'bold 28px monospace'; ctx.fillText('SRC: UTILITY', 16, 48);
    ctx.fillStyle = '#d8dde3'; ctx.font = '22px monospace'; ctx.fillText('AUTO READY', 16, 94);
  });
  const lcdMesh = makeLabelMesh(0.32, 0.16, lcdInfo, true);
  lcdMesh.position.set(dW / 2 - 0.06, dH - 0.22, 0.018);

  const ledUtil = makeLED(0.016, PALETTE.green);
  ledUtil.position.set(dW / 2 + 0.17, dH - 0.17, 0.018);
  const ledGen = makeLED(0.016, PALETTE.charcoal);
  ledGen.position.set(dW / 2 + 0.17, dH - 0.23, 0.018);
  const ledFlt = makeLED(0.016, PALETTE.charcoal);
  ledFlt.position.set(dW / 2 + 0.17, dH - 0.29, 0.018);

  const warn = makeWarningLabel(0.24, 0.12, 'WARNING', 'DUAL POWER SOURCE');
  warn.position.set(dW / 2, 0.17, 0.018);
  const tag = makeAssetTag('ATS-PR-01');
  tag.mesh.position.set(0.22, dH - 0.08, 0.018);

  doorPivot.add(dL, dR, dTop, dBot, dGlass, dHandle, lcdMesh, ledUtil, ledGen, ledFlt, warn, tag.mesh);
  root.add(doorPivot);
  movers.door = makeMover(doorPivot, 'hinge', 'y', 0, -1.95);
  parts.push({ name: 'door', object: doorPivot });

  let state = 'normal';
  let customText = null;
  let elapsed = 0;

  function drawLCD() {
    lcdInfo.redraw((ctx, w, h) => {
      ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
      if (state === 'off') {
        ctx.fillStyle = '#525d6b'; ctx.font = 'bold 28px monospace'; ctx.fillText('SYSTEM OFF', 16, 74);
        return;
      }
      const line1 = customText || (state === 'warning' ? 'SRC: GENERATOR' : state === 'fault' ? 'TRANSFER FAULT' : 'SRC: UTILITY');
      ctx.fillStyle = state === 'fault' ? '#f07070' : state === 'warning' ? '#f0c050' : '#6ee098';
      ctx.font = 'bold 24px monospace'; ctx.fillText(line1.slice(0, 15), 14, 48);
      ctx.fillStyle = '#d8dde3'; ctx.font = '20px monospace';
      ctx.fillText(state === 'warning' ? 'UTIL LOST' : state === 'fault' ? 'LOCKOUT' : '480V SYNC OK', 14, 92);
    });
  }

  root.userData = {
    states: ['normal', 'warning', 'fault', 'off'],
    movers,
    parts,
    setState: (s) => {
      state = s;
      if (s === 'normal') movers.selector.set(0);
      else if (s === 'warning') movers.selector.set(1);
      else if (s === 'fault') movers.selector.set(0.5);
      else if (s === 'off') movers.selector.set(0.5);
      drawLCD();
    },
    setText: (id, text) => {
      if (id === 'asset') {
        tag.info.redraw((ctx, w, h) => {
          ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
          ctx.fillStyle = '#2a3038'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'center';
          ctx.fillText(String(text).slice(0, 10), w / 2, 41);
        });
      } else { customText = String(text); drawLCD(); }
    },
    update: (dt) => {
      elapsed += dt;
      const blink = Math.sin(elapsed * 6) > 0;
      setLED(ledUtil, state === 'normal' ? PALETTE.green : PALETTE.charcoal, state === 'normal' ? 1.0 : 0.05);
      setLED(ledGen, state === 'warning' ? PALETTE.amber : PALETTE.charcoal, state === 'warning' ? 1.0 : 0.05);
      setLED(ledFlt, state === 'fault' ? PALETTE.red : PALETTE.charcoal, state === 'fault' && blink ? 1.2 : 0.05);
    }
  };
  return root;
}

// ============================================================
// 3. LARGE UPS CABINET (double doors, removable battery drawers, LCD)
// ============================================================
export function createLargeUPS(THREE, options = {}) {
  const mats = getSharedMaterials();
  const root = new THREE.Group();
  root.name = 'large_ups_cabinet';
  const batch = new StaticBatcher();
  const parts = [];
  const movers = {};

  const W = 1.60, H = 2.00, D = 0.88;
  const plinthH = 0.10;

  // Plinth & hollow outer frame
  batch.box(W + 0.02, plinthH, D + 0.02, mats.charcoal, 0, plinthH / 2, 0);
  batch.box(W, H - plinthH, 0.04, mats.darkMetal, 0, plinthH + (H - plinthH) / 2, -D / 2 + 0.02);
  batch.box(W, 0.04, D, mats.darkMetal, 0, H - 0.02, 0);
  batch.box(W, 0.035, D, mats.darkMetal, 0, plinthH + 0.0175, 0);
  batch.box(0.035, H - plinthH, D, mats.midMetal, -W / 2 + 0.0175, plinthH + (H - plinthH) / 2, 0);
  batch.box(0.035, H - plinthH, D, mats.midMetal, W / 2 - 0.0175, plinthH + (H - plinthH) / 2, 0);
  // Center divider separating power electronics (left) & battery bay (right)
  batch.box(0.03, H - plinthH - 0.08, D - 0.10, mats.slate, 0, plinthH + (H - plinthH) / 2, -0.02);

  // Top cooling fan shrouds & cable entries
  for (let i = 0; i < 2; i++) {
    batch.cyl(0.20, 0.22, 0.05, 12, mats.charcoal, -0.40 + i * 0.80, H + 0.025, 0);
    batch.cyl(0.16, 0.16, 0.06, 12, mats.silver, -0.40 + i * 0.80, H + 0.028, 0);
    batch.cyl(0.036, 0.04, 0.06, 8, mats.brass, -0.52 + i * 0.18, H + 0.03, -0.28);
  }

  // Left interior: rectifier/inverter modules
  for (let i = 0; i < 3; i++) {
    const my = plinthH + 0.40 + i * 0.46;
    batch.box(0.64, 0.34, 0.56, mats.darkMetal, -0.40, my, -0.06);
    batch.louvers(-0.40, my, 0.23, 0.46, 0.18, 4, 0.014, mats.charcoal, 'z');
    batch.screw(-0.68, my + 0.12, 0.22, 'z');
    batch.screw(-0.12, my + 0.12, 0.22, 'z');
  }

  // Right interior: drawer slide rails for 4 battery drawers
  for (let r = 0; r < 4; r++) {
    const ry = plinthH + 0.22 + r * 0.42;
    batch.box(0.03, 0.03, 0.68, mats.silver, 0.04, ry - 0.14, 0.02);
    batch.box(0.03, 0.03, 0.68, mats.silver, 0.74, ry - 0.14, 0.02);
  }
  // Hinge knuckles on outer edges
  for (const hy of [0.36, 1.02, 1.68]) {
    batch.cyl(0.015, 0.015, 0.07, 8, mats.silver, -W / 2 + 0.01, hy, D / 2 + 0.005);
    batch.cyl(0.015, 0.015, 0.07, 8, mats.silver, W / 2 - 0.01, hy, D / 2 + 0.005);
  }
  batch.louvers(-W / 2 - 0.004, 1.05, 0, 0.48, 0.55, 6, 0.018, mats.charcoal, 'x');
  batch.louvers(W / 2 + 0.004, 1.05, 0, 0.48, 0.55, 6, 0.018, mats.charcoal, 'x');

  batch.build(root, 'ups_static');

  // 4 removable battery drawers (right bay)
  for (let r = 0; r < 4; r++) {
    const ry = plinthH + 0.22 + r * 0.42;
    const drw = new THREE.Group();
    drw.name = `drawer${r + 1}`;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.28, 0.58), mats.plasticDk);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.30, 0.03), mats.midMetal);
    face.position.set(0, 0, 0.30);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.025, 0.012), mats.yellow);
    stripe.position.set(0, 0.09, 0.32);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.04), mats.orange);
    handle.position.set(0, -0.02, 0.335);
    const battL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.38), mats.charcoal);
    battL.position.set(-0.15, 0.06, -0.02);
    const battR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.38), mats.charcoal);
    battR.position.set(0.15, 0.06, -0.02);
    drw.add(body, face, stripe, handle, battL, battR);
    drw.position.set(0.39, ry, 0.02);
    root.add(drw);
    movers[`drawer${r + 1}`] = makeMover(drw, 'slide', 'z', 0.02, 0.46);
    parts.push({ name: `drawer${r + 1}`, object: drw });
  }

  // Double hinged doors
  const doorH = H - plinthH - 0.04, doorW = W / 2 - 0.015;
  const leftPivot = new THREE.Group();
  leftPivot.name = 'leftDoor';
  leftPivot.position.set(-W / 2 + 0.01, plinthH + 0.02, D / 2 + 0.012);
  const ldPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.028), mats.midMetal);
  ldPanel.position.set(doorW / 2, doorH / 2, 0);
  const ldHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.036), mats.silver);
  ldHandle.position.set(doorW - 0.06, doorH * 0.48, 0.028);

  // Status LCD on left door
  const lcdInfo = makeCanvasLabel(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6ee098'; ctx.font = 'bold 28px monospace'; ctx.fillText('ONLINE 98%', 16, 46);
    ctx.fillStyle = '#d8dde3'; ctx.font = '20px monospace'; ctx.fillText(`LOAD: ${options.load ?? 64}%`, 16, 90);
  });
  const lcdMesh = makeLabelMesh(0.38, 0.19, lcdInfo, true);
  lcdMesh.position.set(doorW / 2, doorH - 0.42, 0.018);

  const ledRun = makeLED(0.016, PALETTE.green);
  ledRun.position.set(doorW / 2 - 0.10, doorH - 0.24, 0.018);
  const ledWarn = makeLED(0.016, PALETTE.amber);
  ledWarn.position.set(doorW / 2, doorH - 0.24, 0.018);
  const ledFlt = makeLED(0.016, PALETTE.red);
  ledFlt.position.set(doorW / 2 + 0.10, doorH - 0.24, 0.018);

  const warnL = makeWarningLabel(0.24, 0.12, 'CAUTION', 'HIGH ENERGY UPS');
  warnL.position.set(doorW / 2, 0.42, 0.018);

  leftPivot.add(ldPanel, ldHandle, lcdMesh, ledRun, ledWarn, ledFlt, warnL);
  root.add(leftPivot);
  movers.leftDoor = makeMover(leftPivot, 'hinge', 'y', 0, -1.95);
  parts.push({ name: 'leftDoor', object: leftPivot });

  const rightPivot = new THREE.Group();
  rightPivot.name = 'rightDoor';
  rightPivot.position.set(W / 2 - 0.01, plinthH + 0.02, D / 2 + 0.012);
  const rdPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.028), mats.midMetal);
  rdPanel.position.set(-doorW / 2, doorH / 2, 0);
  const rdHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.036), mats.silver);
  rdHandle.position.set(-doorW + 0.06, doorH * 0.48, 0.028);
  const tag = makeAssetTag('UPS-PR-01');
  tag.mesh.position.set(-doorW / 2, doorH - 0.24, 0.018);
  const warnR = makeWarningLabel(0.24, 0.12, 'BATTERY', 'DC 480V INSIDE');
  warnR.position.set(-doorW / 2, 0.42, 0.018);
  rightPivot.add(rdPanel, rdHandle, tag.mesh, warnR);
  root.add(rightPivot);
  movers.rightDoor = makeMover(rightPivot, 'hinge', 'y', 0, 1.95);
  parts.push({ name: 'rightDoor', object: rightPivot });

  let state = 'normal';
  let customText = null;
  let elapsed = 0;

  function drawLCD() {
    lcdInfo.redraw((ctx, w, h) => {
      ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
      if (state === 'off') {
        ctx.fillStyle = '#525d6b'; ctx.font = 'bold 28px monospace'; ctx.fillText('BYPASS / OFF', 16, 74);
        return;
      }
      const line1 = customText || (state === 'warning' ? 'ON BATTERY' : state === 'fault' ? 'INVERTER FAULT' : 'ONLINE 98%');
      ctx.fillStyle = state === 'fault' ? '#f07070' : state === 'warning' ? '#f0c050' : '#6ee098';
      ctx.font = 'bold 26px monospace'; ctx.fillText(line1.slice(0, 15), 14, 46);
      ctx.fillStyle = '#d8dde3'; ctx.font = '20px monospace';
      ctx.fillText(state === 'warning' ? 'BATT 74% ~18m' : state === 'fault' ? 'ALARM ACTIVE' : `LOAD: ${options.load ?? 64}%`, 14, 92);
    });
  }

  root.userData = {
    states: ['normal', 'warning', 'fault', 'off'],
    movers,
    parts,
    setState: (s) => { state = s; drawLCD(); },
    setText: (id, text) => {
      if (id === 'asset') {
        tag.info.redraw((ctx, w, h) => {
          ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
          ctx.fillStyle = '#2a3038'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'center';
          ctx.fillText(String(text).slice(0, 10), w / 2, 41);
        });
      } else { customText = String(text); drawLCD(); }
    },
    update: (dt) => {
      elapsed += dt;
      const blink = Math.sin(elapsed * 6) > 0;
      setLED(ledRun, state === 'normal' ? PALETTE.green : PALETTE.charcoal, state === 'normal' ? 1.0 : 0.05);
      setLED(ledWarn, state === 'warning' ? PALETTE.amber : PALETTE.charcoal, state === 'warning' && blink ? 1.1 : 0.05);
      setLED(ledFlt, state === 'fault' ? PALETTE.red : PALETTE.charcoal, state === 'fault' && blink ? 1.2 : 0.05);
    }
  };
  return root;
}

// ============================================================
// 4. BATTERY RACK (open steel frame, rows, cables, swollen battery)
// ============================================================
export function createBatteryRack(THREE, options = {}) {
  const mats = getSharedMaterials();
  const root = new THREE.Group();
  root.name = 'battery_rack';
  const batch = new StaticBatcher();
  const parts = [];
  const movers = {};

  const W = 1.48, H = 1.88, D = 0.56;
  const rows = 4, cols = 4;

  // 4 corner uprights + anchor plates + bolts
  for (const sx of [-W / 2 + 0.03, W / 2 - 0.03]) {
    for (const sz of [-D / 2 + 0.03, D / 2 - 0.03]) {
      batch.box(0.055, H, 0.055, mats.darkMetal, sx, H / 2, sz);
      batch.box(0.11, 0.02, 0.11, mats.midMetal, sx, 0.01, sz);
      batch.screw(sx + 0.035, 0.024, sz + 0.035, 'y', 0.008, 0.012);
      batch.screw(sx - 0.035, 0.024, sz - 0.035, 'y', 0.008, 0.012);
    }
  }
  // Top tie bars & diagonal rear cross braces
  batch.box(W, 0.045, 0.045, mats.darkMetal, 0, H - 0.0225, -D / 2 + 0.03);
  batch.box(W, 0.045, 0.045, mats.darkMetal, 0, H - 0.0225, D / 2 - 0.03);
  batch.box(0.04, 0.04, D, mats.darkMetal, -W / 2 + 0.03, H - 0.0225, 0);
  batch.box(0.04, 0.04, D, mats.darkMetal, W / 2 - 0.03, H - 0.0225, 0);
  batch.box(0.03, 2.3, 0.016, mats.slate, 0, H / 2, -D / 2 + 0.01, 0, 0, 0.64);
  batch.box(0.03, 2.3, 0.016, mats.slate, 0, H / 2, -D / 2 + 0.01, 0, 0, -0.64);

  // Side-mounted DC disconnect box
  batch.box(0.16, 0.34, 0.22, mats.midMetal, W / 2 + 0.08, 1.32, 0.06);

  // 4 shelf trays & batteries (one cell at r=2, c=2 will be dynamic/swollen)
  const shelfYs = [0.22, 0.64, 1.06, 1.48];
  const cellW = 0.28, cellH = 0.24, cellD = 0.36;
  const swollenCellPos = new THREE.Vector3();

  shelfYs.forEach((sy, r) => {
    batch.box(W - 0.06, 0.026, D - 0.06, mats.midMetal, 0, sy, 0);
    batch.box(W - 0.06, 0.04, 0.018, mats.yellow, 0, sy + 0.028, D / 2 - 0.028);
    // Side rail lips
    batch.box(0.018, 0.05, D - 0.06, mats.lightMetal, -W / 2 + 0.04, sy + 0.03, 0);
    batch.box(0.018, 0.05, D - 0.06, mats.lightMetal, W / 2 - 0.04, sy + 0.03, 0);

    for (let c = 0; c < cols; c++) {
      const cx = -0.51 + c * 0.34;
      const cy = sy + 0.013 + cellH / 2;
      if (r === 2 && c === 2) {
        swollenCellPos.set(cx, cy, 0);
        continue;
      }
      batch.box(cellW, cellH, cellD, mats.charcoal, cx, cy, 0);
      batch.box(cellW + 0.008, 0.03, cellD + 0.008, mats.plasticDk, cx, cy + cellH / 2 - 0.01, 0);
      // Terminals (+ red, - blue)
      batch.cyl(0.014, 0.016, 0.028, 8, mats.red, cx - 0.08, cy + cellH / 2 + 0.018, 0.10);
      batch.cyl(0.014, 0.016, 0.028, 8, mats.blue, cx + 0.08, cy + cellH / 2 + 0.018, 0.10);
      // Inter-cell cable strap to next cell
      if (c < cols - 1) {
        batch.box(0.18, 0.016, 0.022, mats.orange, cx + 0.17, cy + cellH / 2 + 0.026, 0.10);
      }
    }
    // Vertical jumper cable connecting rows along outer side
    if (r < rows - 1) {
      const sideX = r % 2 === 0 ? 0.60 : -0.60;
      batch.cyl(0.014, 0.014, 0.44, 8, r % 2 === 0 ? mats.red : mats.blue, sideX, sy + 0.36, 0.12);
    }
  });

  // Main feeder cables to DC disconnect
  batch.cyl(0.016, 0.016, 0.36, 8, mats.red, W / 2 + 0.02, 1.50, 0.08, 0, 0, Math.PI / 2);
  batch.cyl(0.016, 0.016, 0.36, 8, mats.blue, W / 2 + 0.02, 1.18, 0.08, 0, 0, Math.PI / 2);

  batch.build(root, 'bat_static');

  // Swollen battery cell (dynamic morph via scale mover)
  const swCell = new THREE.Group();
  swCell.name = 'swollen_battery';
  const swBase = new THREE.Mesh(new THREE.BoxGeometry(cellW, cellH, cellD), mats.charcoal);
  const swLid = new THREE.Mesh(new THREE.BoxGeometry(cellW + 0.008, 0.03, cellD + 0.008), mats.plasticDk);
  swLid.position.y = cellH / 2 - 0.01;
  const swTermP = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.028, 8), mats.red);
  swTermP.position.set(-0.08, cellH / 2 + 0.018, 0.10);
  const swTermN = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.028, 8), mats.blue);
  swTermN.position.set(0.08, cellH / 2 + 0.018, 0.10);
  // Bulge shell that expands out from the cell sides/front when swollen > 0
  const bulgeMat = makeMat(PALETTE.orange, 0.55, 0.1);
  const bulge = new THREE.Mesh(new THREE.BoxGeometry(cellW * 0.86, cellH * 0.78, 0.05, 1, 1, 1), bulgeMat);
  bulge.scale.set(1, 1, 0.2);
  bulge.position.set(0, 0, cellD / 2);
  swCell.add(swBase, swLid, swTermP, swTermN, bulge);
  swCell.position.copy(swollenCellPos);
  root.add(swCell);
  parts.push({ name: 'swollenBattery', object: swCell });

  // Custom mover for swelling (slides bulge forward + expands visibly)
  let swVal = 0;
  movers.swollen = {
    object: bulge,
    kind: 'slide',
    axis: 'z',
    from: 0.06,
    to: 0.16,
    set: (v) => {
      swVal = clamp01(v);
      bulge.position.z = cellD / 2 + swVal * 0.02;
      bulge.scale.set(1, 1, 0.2 + swVal);
      bulge.material.color.setHex(swVal > 0.35 ? 0x8a5a2a : PALETTE.charcoal);
    },
    value: () => swVal
  };
  movers.swollen.set(0);

  // DC breaker handle on side box
  const brkPivot = new THREE.Group();
  brkPivot.name = 'dc_breaker';
  brkPivot.position.set(W / 2 + 0.08, 1.32, 0.18);
  const brkHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.06), mats.orange);
  brkHandle.position.set(0, 0.02, 0.03);
  brkPivot.add(brkHandle);
  root.add(brkPivot);
  movers.breaker = makeMover(brkPivot, 'hinge', 'x', -0.45, 0.55);
  parts.push({ name: 'dcBreaker', object: brkPivot });

  // Labels & LED
  const warn = makeWarningLabel(0.24, 0.12, 'CAUTION', 'BATTERY ACID');
  warn.position.set(-0.48, H - 0.02, D / 2 - 0.006);
  root.add(warn);
  const tag = makeAssetTag('BAT-PR-01');
  tag.mesh.position.set(0.50, H - 0.02, D / 2 - 0.006);
  root.add(tag.mesh);
  const led = makeLED(0.016, PALETTE.green);
  led.position.set(W / 2 + 0.08, 1.44, 0.175);
  root.add(led);

  let state = 'normal';
  let elapsed = 0;

  root.userData = {
    states: ['normal', 'warning', 'fault', 'off'],
    movers,
    parts,
    setState: (s) => {
      state = s;
      if (s === 'fault') movers.swollen.set(1);
      else if (s === 'warning') movers.swollen.set(0.5);
      else movers.swollen.set(0);
    },
    setText: (id, text) => {
      tag.info.redraw((ctx, w, h) => {
        ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.fillStyle = '#2a3038'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'center';
        ctx.fillText(String(text).slice(0, 10), w / 2, 41);
      });
    },
    update: (dt) => {
      elapsed += dt;
      const blink = Math.sin(elapsed * 6) > 0;
      if (state === 'off') setLED(led, PALETTE.charcoal, 0.05);
      else if (state === 'fault') setLED(led, PALETTE.red, blink ? 1.2 : 0.1);
      else if (state === 'warning') setLED(led, PALETTE.amber, blink ? 1.0 : 0.15);
      else setLED(led, PALETTE.green, 0.9);
    }
  };
  return root;
}

// ============================================================
// 5. DIESEL GENERATOR IN HOUSING (doors open, engine, turning fan)
// ============================================================
export function createPDU(THREE, options = {}) {
  const mats = getSharedMaterials();
  const root = new THREE.Group();
  root.name = 'power_distribution_unit';
  const batch = new StaticBatcher();
  const parts = [];
  const movers = {};

  const W = 0.80, H = 1.94, D = 0.72;
  const plinthH = 0.08;

  // Plinth & hollow cabinet
  batch.box(W + 0.02, plinthH, D + 0.02, mats.charcoal, 0, plinthH / 2, 0);
  batch.box(W, H - plinthH, 0.035, mats.darkMetal, 0, plinthH + (H - plinthH) / 2, -D / 2 + 0.0175);
  batch.box(W, 0.035, D, mats.darkMetal, 0, H - 0.0175, 0);
  batch.box(W, 0.035, D, mats.darkMetal, 0, plinthH + 0.0175, 0);
  batch.box(0.035, H - plinthH, D, mats.midMetal, -W / 2 + 0.0175, plinthH + (H - plinthH) / 2, 0);
  batch.box(0.035, H - plinthH, D, mats.midMetal, W / 2 - 0.0175, plinthH + (H - plinthH) / 2, 0);
  // Top cable gland plate
  for (let i = 0; i < 4; i++) {
    batch.cyl(0.028, 0.032, 0.05, 8, mats.brass, -0.22 + i * 0.145, H + 0.025, -0.10);
  }
  // Recessed dead-front inner panel
  batch.box(W - 0.08, H - plinthH - 0.12, 0.025, mats.slate, 0, plinthH + (H - plinthH) / 2, D / 2 - 0.11);
  // Side vents
  batch.louvers(-W / 2 - 0.004, 1.0, 0, 0.40, 0.70, 8, 0.016, mats.charcoal, 'x');
  batch.louvers(W / 2 + 0.004, 1.0, 0, 0.40, 0.70, 8, 0.016, mats.charcoal, 'x');
  // Hinge knuckles
  for (const hy of [0.34, 0.98, 1.62]) {
    batch.cyl(0.014, 0.014, 0.07, 8, mats.silver, -W / 2 + 0.01, hy, D / 2 + 0.004);
  }
  // Corner screws on dead-front
  for (const sx of [-0.30, 0.30]) {
    for (const sy of [0.22, 1.72]) batch.screw(sx, sy, D / 2 - 0.092, 'z', 0.008, 0.01);
  }
  // Circuit slot trim plates for 2 columns of 6 small breakers
  for (let col = 0; col < 2; col++) {
    const cx = col === 0 ? -0.15 : 0.15;
    for (let r = 0; r < 6; r++) {
      const cy = 0.48 + r * 0.13;
      batch.box(0.18, 0.095, 0.022, mats.charcoal, cx, cy, D / 2 - 0.088);
    }
  }
  // Main breaker housing above columns
  batch.box(0.24, 0.16, 0.036, mats.charcoal, 0, 1.38, D / 2 - 0.085);

  batch.build(root, 'pdu_static');

  // Digital meter on dead-front top
  const lcdInfo = makeCanvasLabel(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6ee098'; ctx.font = 'bold 28px monospace'; ctx.fillText('208V  142A', 16, 48);
    ctx.fillStyle = '#d8dde3'; ctx.font = '20px monospace'; ctx.fillText('12 CKT ACTIVE', 16, 92);
  });
  const lcdMesh = makeLabelMesh(0.32, 0.16, lcdInfo, true);
  lcdMesh.position.set(0, 1.66, D / 2 - 0.094);
  root.add(lcdMesh);

  // Main breaker handle
  const mainBrk = new THREE.Group();
  mainBrk.name = 'mainBreaker';
  mainBrk.position.set(0, 1.38, D / 2 - 0.064);
  const mbBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.05), mats.orange);
  mbBar.position.set(0, 0, 0.02);
  mainBrk.add(mbBar);
  root.add(mainBrk);
  movers.mainBreaker = makeMover(mainBrk, 'hinge', 'x', -0.42, 0.42);
  parts.push({ name: 'mainBreaker', object: mainBrk });

  // Two columns of 6 small branch breakers that flip one by one
  for (let col = 0; col < 2; col++) {
    const cx = col === 0 ? -0.15 : 0.15;
    const prefix = col === 0 ? 'L' : 'R';
    for (let r = 0; r < 6; r++) {
      const cy = 0.48 + r * 0.13;
      const bGrp = new THREE.Group();
      bGrp.name = `breaker${prefix}${r + 1}`;
      bGrp.position.set(cx, cy, D / 2 - 0.072);
      const toggle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.022, 0.042), mats.blue);
      toggle.position.set(0, 0, 0.018);
      bGrp.add(toggle);
      root.add(bGrp);
      movers[`breaker${prefix}${r + 1}`] = makeMover(bGrp, 'hinge', 'x', -0.45, 0.45);
      parts.push({ name: `breaker${prefix}${r + 1}`, object: bGrp });
    }
  }

  // Outer hinged door with window
  const dW = W - 0.04, dH = H - plinthH - 0.04;
  const dPivot = new THREE.Group();
  dPivot.name = 'door';
  dPivot.position.set(-W / 2 + 0.02, plinthH + 0.02, D / 2 + 0.01);
  const dL = new THREE.Mesh(new THREE.BoxGeometry(0.09, dH, 0.024), mats.midMetal);
  dL.position.set(0.045, dH / 2, 0);
  const dR = new THREE.Mesh(new THREE.BoxGeometry(0.09, dH, 0.024), mats.midMetal);
  dR.position.set(dW - 0.045, dH / 2, 0);
  const dT = new THREE.Mesh(new THREE.BoxGeometry(dW - 0.18, 0.22, 0.024), mats.midMetal);
  dT.position.set(dW / 2, dH - 0.11, 0);
  const dB = new THREE.Mesh(new THREE.BoxGeometry(dW - 0.18, 0.22, 0.024), mats.midMetal);
  dB.position.set(dW / 2, 0.11, 0);
  const dGlass = new THREE.Mesh(new THREE.PlaneGeometry(dW - 0.18, dH - 0.44), mats.glass);
  dGlass.position.set(dW / 2, dH / 2, 0.004);
  const dHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.032), mats.silver);
  dHandle.position.set(dW - 0.05, dH * 0.48, 0.026);
  const warn = makeWarningLabel(0.22, 0.11, 'CAUTION', 'PDU 208V/120V');
  warn.position.set(dW / 2, 0.11, 0.016);
  const tag = makeAssetTag('PDU-DH-01');
  tag.mesh.position.set(dW / 2, dH - 0.11, 0.016);
  const led = makeLED(0.016, PALETTE.green);
  led.position.set(dW / 2 + 0.16, dH - 0.11, 0.016);
  dPivot.add(dL, dR, dT, dB, dGlass, dHandle, warn, tag.mesh, led);
  root.add(dPivot);
  movers.door = makeMover(dPivot, 'hinge', 'y', 0, -1.95);
  parts.push({ name: 'door', object: dPivot });

  let state = 'normal';
  let customText = null;
  let elapsed = 0;

  function drawLCD() {
    lcdInfo.redraw((ctx, w, h) => {
      ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
      if (state === 'off') { ctx.fillStyle = '#525d6b'; ctx.font = 'bold 26px monospace'; ctx.fillText('OFFLINE', 16, 74); return; }
      const line1 = customText || (state === 'warning' ? 'HIGH LOAD 88%' : state === 'fault' ? 'CKT TRIP R3' : '208V  142A');
      ctx.fillStyle = state === 'fault' ? '#f07070' : state === 'warning' ? '#f0c050' : '#6ee098';
      ctx.font = 'bold 26px monospace'; ctx.fillText(line1.slice(0, 15), 14, 48);
      ctx.fillStyle = '#d8dde3'; ctx.font = '20px monospace';
      ctx.fillText(state === 'fault' ? 'BREAKER OPEN' : '12 CKT ACTIVE', 14, 92);
    });
  }

  root.userData = {
    states: ['normal', 'warning', 'fault', 'off'],
    movers,
    parts,
    setState: (s) => {
      state = s;
      if (s === 'fault') movers.breakerR3.set(1);
      else if (s === 'normal') movers.breakerR3.set(0);
      if (s === 'off') movers.mainBreaker.set(1);
      else movers.mainBreaker.set(0);
      drawLCD();
    },
    setText: (id, text) => {
      if (id === 'asset') {
        tag.info.redraw((ctx, w, h) => {
          ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
          ctx.fillStyle = '#2a3038'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'center';
          ctx.fillText(String(text).slice(0, 10), w / 2, 41);
        });
      } else { customText = String(text); drawLCD(); }
    },
    update: (dt) => {
      elapsed += dt;
      const blink = Math.sin(elapsed * 6) > 0;
      if (state === 'off') setLED(led, PALETTE.charcoal, 0.05);
      else if (state === 'fault') setLED(led, PALETTE.red, blink ? 1.2 : 0.1);
      else if (state === 'warning') setLED(led, PALETTE.amber, blink ? 1.0 : 0.15);
      else setLED(led, PALETTE.green, 0.9);
    }
  };
  return root;
}

// ============================================================
// 7. OVERHEAD POWER BUSWAY (3 m section, origin at center, tap-off boxes)
// ============================================================
export function createBusway(THREE, options = {}) {
  const mats = getSharedMaterials();
  const root = new THREE.Group();
  root.name = 'overhead_power_busway';
  const batch = new StaticBatcher();
  const parts = [];
  const movers = {};

  const len = 3.0, bH = 0.20, bD = 0.16;

  // Main extruded busway housing (origin at center 0,0,0)
  batch.box(len, bH, bD, mats.midMetal, 0, 0, 0);
  // Cooling fins along top/bottom
  for (let i = 0; i < 4; i++) {
    batch.box(len - 0.08, 0.014, 0.012, mats.lightMetal, 0, bH / 2 + 0.008, -0.055 + i * 0.036);
  }
  // End-to-end joiner flanges & copper busbar stubs at x = ±1.5
  for (const sx of [-len / 2, len / 2]) {
    batch.box(0.04, bH + 0.06, bD + 0.06, mats.darkMetal, sx, 0, 0);
    for (const fy of [-0.09, 0.09]) {
      for (const fz of [-0.08, 0.08]) batch.screw(sx + (sx > 0 ? 0.02 : -0.02), fy, fz, 'x', 0.01, 0.022);
    }
    for (let c = 0; c < 4; c++) {
      batch.box(0.06, 0.022, 0.02, mats.copper, sx, -0.05 + c * 0.033, 0);
    }
  }
  // Continuous front safety stripe + tap-off slot openings
  batch.box(len - 0.10, 0.025, 0.008, mats.yellow, 0, 0.04, bD / 2 + 0.004);
  for (const tx of [-0.85, 0.85]) {
    batch.box(0.32, 0.035, 0.10, mats.charcoal, tx, -bH / 2 + 0.01, 0);
    // Hanger rod clamps
    const hx = tx * 0.6;
    batch.box(0.06, 0.24, bD + 0.04, mats.silver, hx, 0, 0);
    batch.cyl(0.012, 0.012, 0.34, 8, mats.silver, hx, 0.28, -0.06);
    batch.cyl(0.012, 0.012, 0.34, 8, mats.silver, hx, 0.28, 0.06);
  }
  // Extra bolts along length
  for (let i = 0; i < 6; i++) {
    batch.screw(-1.25 + i * 0.50, -0.05, bD / 2 + 0.004, 'z', 0.008, 0.01);
  }
  batch.build(root, 'bus_static');

  // 2 plug-in tap-off boxes with switches
  const leds = [];
  [-0.85, 0.85].forEach((tx, idx) => {
    const tap = new THREE.Group();
    tap.name = `tap${idx + 1}`;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 0.24), mats.darkMetal);
    body.position.set(0, -0.15, 0.02);
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.02), mats.midMetal);
    front.position.set(0, -0.15, 0.145);
    const dropPlug = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.06, 8), mats.blue);
    dropPlug.position.set(0, -0.33, 0.02);
    // Copper stabs rising into slot
    for (let s = 0; s < 3; s++) {
      const stab = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.018), mats.copper);
      stab.position.set(-0.07 + s * 0.07, 0.025, 0);
      tap.add(stab);
    }
    const led = makeLED(0.014, PALETTE.green);
    led.position.set(0.08, -0.08, 0.16);
    leds.push(led);

    // Side disconnect switch handle
    const swPivot = new THREE.Group();
    swPivot.name = `tap${idx + 1}Switch`;
    swPivot.position.set(0.175, -0.14, 0.04);
    const swBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.026), mats.orange);
    swBar.position.set(0.01, 0.04, 0);
    swPivot.add(swBar);
    tap.add(body, front, dropPlug, led, swPivot);
    tap.position.set(tx, -bH / 2, 0);
    root.add(tap);

    movers[`tap${idx + 1}Plug`] = makeMover(tap, 'slide', 'y', -bH / 2, -bH / 2 - 0.10);
    movers[`tap${idx + 1}Switch`] = makeMover(swPivot, 'hinge', 'x', -0.5, 0.5);
    parts.push({ name: `tap${idx + 1}`, object: tap });
    parts.push({ name: `tap${idx + 1}Switch`, object: swPivot });
  });

  const warn = makeWarningLabel(0.22, 0.10, 'BUSWAY', '400V 3-PHASE');
  warn.position.set(0, 0, bD / 2 + 0.008);
  root.add(warn);
  const tag = makeAssetTag('BUS-DH-01');
  tag.mesh.position.set(-0.36, 0, bD / 2 + 0.008);
  root.add(tag.mesh);

  let state = 'normal';
  let elapsed = 0;

  root.userData = {
    states: ['normal', 'warning', 'fault', 'off'],
    movers,
    parts,
    setState: (s) => { state = s; },
    setText: (id, text) => {
      tag.info.redraw((ctx, w, h) => {
        ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.fillStyle = '#2a3038'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'center';
        ctx.fillText(String(text).slice(0, 10), w / 2, 41);
      });
    },
    update: (dt) => {
      elapsed += dt;
      const blink = Math.sin(elapsed * 6) > 0;
      leds.forEach((l) => {
        if (state === 'off') setLED(l, PALETTE.charcoal, 0.05);
        else if (state === 'fault') setLED(l, PALETTE.red, blink ? 1.2 : 0.1);
        else if (state === 'warning') setLED(l, PALETTE.amber, blink ? 1.0 : 0.15);
        else setLED(l, PALETTE.green, 0.9);
      });
    }
  };
  return root;
}

// ============================================================
// 8. PORTABLE LOAD TESTER ON WHEELS (cable reel, dial, fan)
// ============================================================