// From Gemini's power-room.html, the machines only; the viewer is left out.
import * as THREE from 'three'


// ============================================================
// PALETTE (every color >= #2a3038; no clamping/alteration)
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
  blue:        0x3a70a8,
  blueLt:      0x62a0dc,
  cyan:        0x4ca8b8,
  yellow:      0xd4a63a,
  amber:       0xdc8c2c,
  orange:      0xcc6432,
  red:         0xb83c3c,
  green:       0x3c945c,
  greenLt:     0x62d48c,
  brass:       0xb89a56,
  copper:      0xb86f48,
  glassTint:   0x7aa0b8,
  rubber:      0x2d333b,
  wear:        0x606973,
  genYellow:   0xc89e38,
  batteryGray: 0x48525e,
  swollenTint: 0x5c534a
};

// ============================================================
// SHARED HELPERS & GEOMETRY MERGING
// ============================================================
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;

function makeMat(color, roughness = 0.58, metalness = 0.25, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function createSharedMaterials() {
  return {
    charcoal:    makeMat(PALETTE.charcoal, 0.65, 0.28),
    darkMetal:   makeMat(0x98a2ad, 0.54, 0.55),
    slate:       makeMat(0xaab3bd, 0.50, 0.55),
    midMetal:    makeMat(0xbcc4cd, 0.46, 0.62),
    lightMetal:  makeMat(PALETTE.steel, 0.42, 0.68),
    silver:      makeMat(PALETTE.silver, 0.34, 0.80),
    offWhite:    makeMat(PALETTE.offWhite, 0.52, 0.08),
    cream:       makeMat(PALETTE.cream, 0.62, 0.04),
    plasticDk:   makeMat(PALETTE.plasticDk, 0.60, 0.08),
    plasticLt:   makeMat(PALETTE.plasticLt, 0.55, 0.05),
    rubber:      makeMat(PALETTE.rubber, 0.86, 0.02),
    blue:        makeMat(PALETTE.blue, 0.48, 0.18),
    yellow:      makeMat(PALETTE.yellow, 0.48, 0.16),
    genYellow:   makeMat(PALETTE.genYellow, 0.46, 0.22),
    amber:       makeMat(PALETTE.amber, 0.46, 0.18),
    orange:      makeMat(PALETTE.orange, 0.50, 0.15),
    red:         makeMat(PALETTE.red, 0.46, 0.14),
    green:       makeMat(PALETTE.green, 0.48, 0.16),
    brass:       makeMat(PALETTE.brass, 0.36, 0.78),
    copper:      makeMat(PALETTE.copper, 0.38, 0.78),
    wear:        makeMat(PALETTE.wear, 0.72, 0.42),
    batteryGray: makeMat(PALETTE.batteryGray, 0.56, 0.10),
    swollen:     makeMat(PALETTE.swollenTint, 0.64, 0.08),
    glass:       makeMat(PALETTE.glassTint, 0.18, 0.10, { transparent: true, opacity: 0.32, depthWrite: false })
  };
}

function mergeGeos(geometries) {
  let totalVerts = 0;
  const processed = geometries.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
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
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)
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
  torus(r, tube, rSeg, tSeg, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.add(new THREE.TorusGeometry(r, tube, rSeg, tSeg), mat, x, y, z, rx, ry, rz);
  }
  // Add a grid of louver vents on a face facing +Z, -Z, +X, or -X
  ventsZ(cx, cy, z, w, h, count, mat) {
    const step = h / count;
    for (let i = 0; i < count; i++) {
      this.box(w, Math.max(0.008, step * 0.48), 0.01, mat, cx, cy - h / 2 + step * (i + 0.5), z);
    }
  }
  ventsX(x, cy, cz, d, h, count, mat) {
    const step = h / count;
    for (let i = 0; i < count; i++) {
      this.box(0.01, Math.max(0.008, step * 0.48), d, mat, x, cy - h / 2 + step * (i + 0.5), cz);
    }
  }
  // Screw head detail along Z face
  screwsZ(coords, z, mat, r = 0.007) {
    for (const [x, y] of coords) {
      this.cyl(r, r, 0.006, 6, mat, x, y, z, Math.PI / 2, 0, 0);
    }
  }
  screwsX(coords, x, mat, r = 0.007) {
    for (const [y, z] of coords) {
      this.cyl(r, r, 0.006, 6, mat, x, y, z, 0, 0, Math.PI / 2);
    }
  }
  build(parent, namePrefix = 'static') {
    let i = 0;
    for (const [mat, geos] of this.buckets.entries()) {
      const merged = mergeGeos(geos);
      const mesh = new THREE.Mesh(merged, mat);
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

function makeLabelMesh(wM, hM, canvasInfo, emissive = false, intensity = 0.68) {
  const mat = emissive
    ? new THREE.MeshStandardMaterial({
        map: canvasInfo.tex,
        emissiveMap: canvasInfo.tex,
        emissive: 0xffffff,
        emissiveIntensity: intensity,
        roughness: 0.34,
        metalness: 0.05
      })
    : new THREE.MeshStandardMaterial({
        map: canvasInfo.tex,
        roughness: 0.65,
        metalness: 0.04
      });
  return new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
}

function drawWarningTriangle(ctx, x, y, size) {
  ctx.fillStyle = '#d4a63a';
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.55);
  ctx.lineTo(x + size * 0.55, y + size * 0.45);
  ctx.lineTo(x - size * 0.55, y + size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2a3038';
  ctx.lineWidth = Math.max(2, size * 0.09);
  ctx.stroke();
  ctx.fillStyle = '#2a3038';
  ctx.font = `bold ${Math.round(size * 0.62)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', x, y + size * 0.08);
}

function makeWarningSticker(wM, hM, title, sub) {
  const info = makeCanvasLabel(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e0dbd0'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d4a63a'; ctx.fillRect(4, 4, w - 8, 42);
    ctx.strokeStyle = '#2a3038'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
    drawWarningTriangle(ctx, 32, 26, 28);
    ctx.fillStyle = '#2a3038'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(title, 58, 34);
    ctx.font = 'bold 20px monospace';
    ctx.fillText(sub, 16, 82);
    ctx.font = '15px monospace';
    ctx.fillText('LOCKOUT / TAGOUT REQ', 16, 108);
  });
  return makeLabelMesh(wM, hM, info);
}

function makeAssetTag(wM, hM, tagText) {
  const info = makeCanvasLabel(192, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#2a3038'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('ASSET ID', 10, 22);
    ctx.font = 'bold 22px monospace';
    ctx.fillText(tagText, 10, 48);
  });
  return { mesh: makeLabelMesh(wM, hM, info), info };
}

function makeLED(radius = 0.013, color = 0x3c945c) {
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

function makeMover(object, kind, axis, from, to, applyFn) {
  let cur = 0;
  const entry = {
    object,
    kind,
    axis,
    from,
    to,
    set(value) {
      cur = clamp01(Number(value) || 0);
      applyFn(cur);
    },
    value() { return cur; }
  };
  entry.set(0);
  return entry;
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
// 1. MAIN SWITCHBOARD (3 bays, rack-out breakers on rails, meters)
// ============================================================
export function createDieselGenerator(THREE, options = {}) {
  const mats = createSharedMaterials();
  const root = new THREE.Group();
  root.name = 'diesel_generator';
  const batch = new StaticBatcher();
  const parts = [];
  const movers = {};
  const W = 2.60, H = 1.48, D = 1.16, skidH = 0.14;

  // Heavy base skid & lifting eyes
  batch.box(W + 0.12, skidH, D + 0.08, mats.charcoal, 0, skidH / 2, 0);
  for (const sx of [-W / 2, W / 2]) {
    batch.box(0.08, 0.06, 0.08, mats.yellow, sx, skidH + 0.03, D / 2 + 0.02);
    batch.box(0.08, 0.06, 0.08, mats.yellow, sx, skidH + 0.03, -D / 2 - 0.02);
  }
  // Housing ends (front +X radiator end, rear -X alternator/control end) and roof
  batch.box(0.08, H - skidH, D, mats.genYellow, W / 2 - 0.04, skidH + (H - skidH) / 2, 0);
  batch.box(0.08, H - skidH, D, mats.genYellow, -W / 2 + 0.04, skidH + (H - skidH) / 2, 0);
  batch.box(W, 0.08, D, mats.darkMetal, 0, H - 0.04, 0);
  // Roof exhaust muffler & rain-cap pipe
  batch.cyl(0.14, 0.14, 0.72, 12, mats.midMetal, -0.35, H + 0.16, 0, 0, 0, Math.PI / 2);
  batch.cyl(0.055, 0.055, 0.36, 10, mats.silver, -0.68, H + 0.34, 0);
  // Radiator grille on +X end
  batch.ventsX(W / 2 + 0.005, 0.80, 0, 0.76, 0.92, 12, mats.charcoal);
  // Rear control panel box on -X end
  batch.box(0.10, 0.44, 0.46, mats.darkMetal, -W / 2 - 0.04, 0.94, 0);

  // Interior V-block diesel engine (visible when side doors open)
  batch.box(1.12, 0.48, 0.50, mats.darkMetal, 0.06, skidH + 0.36, 0);
  batch.box(0.98, 0.24, 0.42, mats.midMetal, 0.06, skidH + 0.70, 0);
  // Alternator bellhousing
  batch.cyl(0.28, 0.28, 0.56, 12, mats.blue, -0.78, skidH + 0.36, 0, 0, 0, Math.PI / 2);
  // Exhaust manifold pipes
  batch.cyl(0.045, 0.045, 0.88, 8, mats.wear, 0.06, skidH + 0.84, 0.22, 0, 0, Math.PI / 2);
  batch.cyl(0.045, 0.045, 0.88, 8, mats.wear, 0.06, skidH + 0.84, -0.22, 0, 0, Math.PI / 2);
  // Fuel filter & air cleaner canisters
  batch.cyl(0.065, 0.065, 0.22, 8, mats.orange, 0.32, skidH + 0.56, 0.30);
  batch.cyl(0.095, 0.095, 0.26, 10, mats.charcoal, -0.28, skidH + 0.88, 0.16, 0, 0, Math.PI / 2);
  // Engine mount struts
  for (const mx of [-0.42, 0.52]) {
    for (const mz of [-0.26, 0.26]) {
      batch.box(0.08, 0.14, 0.08, mats.rubber, mx, skidH + 0.07, mz);
    }
  }
  // Corner trim rails & hinges
  for (const sz of [-D / 2, D / 2]) {
    batch.cyl(0.018, 0.018, 0.08, 8, mats.silver, -W / 2 + 0.10, 0.52, sz);
    batch.cyl(0.018, 0.018, 0.08, 8, mats.silver, -W / 2 + 0.10, 1.12, sz);
    batch.cyl(0.018, 0.018, 0.08, 8, mats.silver, W / 2 - 0.10, 0.52, sz);
    batch.cyl(0.018, 0.018, 0.08, 8, mats.silver, W / 2 - 0.10, 1.12, sz);
  }
  batch.build(root, 'gen_static');

  // Cooling fan (rotates inside radiator end +X)
  const fanGroup = new THREE.Group();
  fanGroup.name = 'fan';
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), mats.silver);
  fanHub.rotation.z = Math.PI / 2;
  fanGroup.add(fanHub);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.28, 0.075), mats.yellow);
    blade.position.set(0, Math.sin(a) * 0.22, Math.cos(a) * 0.22);
    blade.rotation.x = a;
    blade.rotation.y = 0.22;
    fanGroup.add(blade);
  }
  fanGroup.position.set(0.96, 0.78, 0);
  root.add(fanGroup);
  parts.push({ name: 'fan', mesh: fanGroup });

  // Double hinged side doors on +Z front side
  const dH = H - skidH - 0.10;
  const dW = (W - 0.18) / 2;
  const doorFrontL = new THREE.Group();
  doorFrontL.name = 'frontLeftDoor';
  doorFrontL.position.set(-W / 2 + 0.08, skidH + 0.02, D / 2 + 0.012);
  const flPanel = new THREE.Mesh(new THREE.BoxGeometry(dW - 0.01, dH, 0.03), mats.genYellow);
  flPanel.position.set(dW / 2, dH / 2, 0);
  const flLatch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.03), mats.charcoal);
  flLatch.position.set(dW - 0.08, dH * 0.45, 0.025);
  const genTag = makeAssetTag(0.24, 0.08, 'GEN-DC01-500K');
  genTag.mesh.position.set(dW / 2, dH - 0.22, 0.02);
  doorFrontL.add(flPanel, flLatch, genTag.mesh);
  root.add(doorFrontL);
  parts.push({ name: 'frontLeftDoor', mesh: doorFrontL });

  const doorFrontR = new THREE.Group();
  doorFrontR.name = 'frontRightDoor';
  doorFrontR.position.set(W / 2 - 0.08, skidH + 0.02, D / 2 + 0.012);
  const frPanel = new THREE.Mesh(new THREE.BoxGeometry(dW - 0.01, dH, 0.03), mats.genYellow);
  frPanel.position.set(-dW / 2, dH / 2, 0);
  const frLatch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.03), mats.charcoal);
  frLatch.position.set(-dW + 0.08, dH * 0.45, 0.025);
  const warn = makeWarningSticker(0.32, 0.16, 'AUTO START', 'HEARING PROT REQ');
  warn.position.set(-dW / 2, dH - 0.28, 0.02);
  doorFrontR.add(frPanel, frLatch, warn);
  root.add(doorFrontR);
  parts.push({ name: 'frontRightDoor', mesh: doorFrontR });

  // Side control screen on -X panel
  const lcd = makeCanvasLabel(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#62d48c'; ctx.font = 'bold 28px monospace'; ctx.fillText('GEN RUNNING', 16, 44);
    ctx.fillStyle = '#e6ebf0'; ctx.font = '22px monospace'; ctx.fillText('1800 RPM  480V', 16, 86);
  });
  const lcdMesh = makeLabelMesh(0.36, 0.18, lcd, true, 0.72);
  lcdMesh.position.set(-W / 2 - 0.095, 0.96, 0);
  lcdMesh.rotation.y = -Math.PI / 2;
  root.add(lcdMesh);

  // Beacon light on roof
  const beacon = makeLED(0.038, PALETTE.green);
  beacon.position.set(-0.98, H + 0.045, 0);
  beacon.rotation.x = 0;
  root.add(beacon);

  movers.frontLeftDoor = makeMover(doorFrontL, 'hinge', 'y', 0, -1.85, (v) => {
    doorFrontL.rotation.y = lerp(0, -1.85, v);
  });
  movers.frontRightDoor = makeMover(doorFrontR, 'hinge', 'y', 0, 1.85, (v) => {
    doorFrontR.rotation.y = lerp(0, 1.85, v);
  });
  movers.fan = makeMover(fanGroup, 'turn', 'x', 0, Math.PI * 2, (v) => {
    fanGroup.rotation.x = v * Math.PI * 2;
  });

  let state = 'normal';
  let customText = null;
  let elapsed = 0;

  function drawLCD() {
    lcd.redraw((ctx, w, h) => {
      ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
      if (state === 'off') {
        ctx.fillStyle = '#525d6b'; ctx.font = 'bold 30px monospace'; ctx.fillText('STOPPED', 52, 74);
        return;
      }
      const c = state === 'fault' ? '#e06060' : state === 'warning' ? '#f0b84c' : '#62d48c';
      ctx.fillStyle = c; ctx.font = 'bold 28px monospace';
      ctx.fillText(customText || (state === 'fault' ? 'OVER TEMP' : state === 'warning' ? 'LOW FUEL' : 'GEN RUNNING'), 16, 44);
      ctx.fillStyle = '#e6ebf0'; ctx.font = '22px monospace';
      ctx.fillText(state === 'fault' ? 'SHUTDOWN' : state === 'warning' ? 'FUEL 18%  480V' : '1800 RPM  480V', 16, 86);
    });
  }

  root.userData = {
    movers,
    states: ['normal', 'warning', 'fault', 'off'],
    parts,
    setState: (s) => { state = s; drawLCD(); },
    setText: (id, text) => {
      if (id === 'asset') {
        genTag.info.redraw((ctx, w, h) => {
          ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
          ctx.fillStyle = '#2a3038'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('ASSET ID', 10, 22);
          ctx.font = 'bold 22px monospace'; ctx.fillText(String(text).slice(0, 12), 10, 48);
        });
      } else {
        customText = String(text).slice(0, 14);
        drawLCD();
      }
    },
    update: (dt) => {
      elapsed += dt;
      const blink = Math.sin(elapsed * 7) > 0;
      if (state === 'normal' || state === 'warning') {
        fanGroup.rotation.x += dt * (state === 'warning' ? 14 : 9);
      }
      if (state === 'off') setLED(beacon, PALETTE.charcoal, 0.05);
      else if (state === 'fault') setLED(beacon, PALETTE.red, blink ? 1.3 : 0.12);
      else if (state === 'warning') setLED(beacon, PALETTE.amber, blink ? 1.1 : 0.15);
      else setLED(beacon, PALETTE.green, 0.95);
    }
  };
  return root;
}

// ============================================================
// 6. FLOOR-STANDING PDU (door, two columns of small flip breakers)
// ============================================================
export function createLoadTester(THREE, options = {}) {
  const mats = createSharedMaterials();
  const root = new THREE.Group();
  root.name = 'portable_load_tester';
  const batch = new StaticBatcher();
  const parts = [];
  const movers = {};
  const W = 0.64, H = 0.88, D = 0.54, wheelR = 0.075;

  // 4 Swivel caster wheels
  for (const sx of [-0.24, 0.24]) {
    for (const sz of [-0.20, 0.20]) {
      batch.cyl(wheelR, wheelR, 0.04, 12, mats.rubber, sx, wheelR, sz, 0, 0, Math.PI / 2);
      batch.cyl(0.032, 0.032, 0.048, 8, mats.silver, sx, wheelR, sz, 0, 0, Math.PI / 2);
      batch.box(0.06, 0.08, 0.06, mats.midMetal, sx, wheelR * 1.5 + 0.01, sz);
    }
  }
  const by = wheelR * 2 + 0.02;
  // Main chassis body
  batch.box(W, H - by, D, mats.slate, 0, by + (H - by) / 2, 0);
  // Protective bumper rails around top & push handle at rear
  batch.box(W + 0.04, 0.03, D + 0.04, mats.yellow, 0, H - 0.015, 0);
  batch.cyl(0.016, 0.016, 0.22, 8, mats.silver, -0.26, H + 0.11, -D / 2 + 0.03);
  batch.cyl(0.016, 0.016, 0.22, 8, mats.silver, 0.26, H + 0.11, -D / 2 + 0.03);
  batch.cyl(0.018, 0.018, 0.56, 8, mats.charcoal, 0, H + 0.22, -D / 2 + 0.03, 0, 0, Math.PI / 2);

  // Side exhaust louvers
  batch.ventsX(-W / 2 - 0.004, 0.54, 0, 0.34, 0.44, 8, mats.charcoal);
  // Side mounting bracket for cable reel on +X
  batch.box(0.06, 0.06, 0.06, mats.darkMetal, W / 2 + 0.03, 0.54, 0);
  // Fan shroud ring on top
  batch.torus(0.20, 0.018, 6, 16, mats.darkMetal, 0, H + 0.018, 0.02, Math.PI / 2, 0, 0);
  // Test lead terminal lugs on front lower panel
  for (let i = 0; i < 4; i++) {
    batch.cyl(0.022, 0.022, 0.04, 8, i === 0 ? mats.red : i === 1 ? mats.blue : i === 2 ? mats.yellow : mats.green,
      -0.18 + i * 0.12, 0.32, D / 2 + 0.02, Math.PI / 2, 0, 0);
  }
  batch.screwsZ([[-0.28, 0.80], [0.28, 0.80], [-0.28, 0.24], [0.28, 0.24]], D / 2 + 0.004, mats.silver);
  batch.build(root, 'lt_static');

  // Spinning cooling fan on top
  const fanGrp = new THREE.Group();
  fanGrp.name = 'fan';
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), mats.silver);
  fanGrp.add(hub);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.048), mats.orange);
    b.position.set(Math.cos(a) * 0.10, 0, Math.sin(a) * 0.10);
    b.rotation.y = -a;
    b.rotation.x = 0.25;
    fanGrp.add(b);
  }
  fanGrp.position.set(0, H + 0.016, 0.02);
  root.add(fanGrp);
  parts.push({ name: 'fan', mesh: fanGrp });

  // Turning cable reel on +X side
  const reelGrp = new THREE.Group();
  reelGrp.name = 'cableReel';
  const rFlange1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.014, 14), mats.yellow);
  rFlange1.rotation.z = Math.PI / 2;
  rFlange1.position.x = -0.05;
  const rFlange2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.014, 14), mats.yellow);
  rFlange2.rotation.z = Math.PI / 2;
  rFlange2.position.x = 0.05;
  const rCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.09, 14), mats.rubber);
  rCoil.rotation.z = Math.PI / 2;
  const rCrank = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.02), mats.silver);
  rCrank.position.set(0.085, 0.11, 0);
  reelGrp.add(rFlange1, rFlange2, rCoil, rCrank);
  reelGrp.position.set(W / 2 + 0.11, 0.54, 0);
  root.add(reelGrp);
  parts.push({ name: 'cableReel', mesh: reelGrp });

  // Rotary load dial on front face
  const dialGrp = new THREE.Group();
  dialGrp.name = 'dial';
  const dKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.036, 12), mats.charcoal);
  dKnob.rotation.x = Math.PI / 2;
  const dPtr = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.048, 0.016), mats.yellow);
  dPtr.position.set(0, 0.018, 0.022);
  dialGrp.add(dKnob, dPtr);
  dialGrp.position.set(0.16, 0.56, D / 2 + 0.02);
  root.add(dialGrp);
  parts.push({ name: 'dial', mesh: dialGrp });

  // Front meter LCD
  const lcd = makeCanvasLabel(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#62d48c'; ctx.lineWidth = 4; ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#62d48c'; ctx.font = 'bold 26px monospace'; ctx.fillText('LOAD: 50 kW', 14, 46);
    ctx.fillStyle = '#e6ebf0'; ctx.font = '22px monospace'; ctx.fillText('208V  139A', 14, 88);
  });
  const lcdMesh = makeLabelMesh(0.32, 0.16, lcd, true, 0.72);
  lcdMesh.position.set(-0.08, 0.58, D / 2 + 0.008);
  root.add(lcdMesh);

  const led = makeLED(0.014, PALETTE.green);
  led.position.set(0.16, 0.70, D / 2 + 0.01);
  root.add(led);

  const tag = makeAssetTag(0.18, 0.06, 'LT-PORT-02');
  tag.mesh.position.set(-0.14, 0.74, D / 2 + 0.008);
  root.add(tag.mesh);

  movers.cableReel = makeMover(reelGrp, 'turn', 'x', 0, Math.PI * 2, (v) => {
    reelGrp.rotation.x = v * Math.PI * 2;
  });
  movers.dial = makeMover(dialGrp, 'turn', 'z', 0.8, -2.2, (v) => {
    dialGrp.rotation.z = lerp(0.8, -2.2, v);
  });
  movers.fan = makeMover(fanGrp, 'turn', 'y', 0, Math.PI * 2, (v) => {
    fanGrp.rotation.y = v * Math.PI * 2;
  });

  let state = 'normal';
  let customText = null;
  let elapsed = 0;

  function drawLCD() {
    lcd.redraw((ctx, w, h) => {
      ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
      if (state === 'off') {
        ctx.fillStyle = '#525d6b'; ctx.font = 'bold 34px monospace'; ctx.fillText('STANDBY', 50, 74);
        return;
      }
      const c = state === 'fault' ? '#e06060' : state === 'warning' ? '#f0b84c' : '#62d48c';
      ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = c; ctx.font = 'bold 26px monospace';
      ctx.fillText(customText || (state === 'fault' ? 'OVERHEAT' : state === 'warning' ? 'LOAD: 95 kW' : 'LOAD: 50 kW'), 14, 46);
      ctx.fillStyle = '#e6ebf0'; ctx.font = '22px monospace';
      ctx.fillText(state === 'fault' ? 'TRIP  0A' : state === 'warning' ? '208V  264A' : '208V  139A', 14, 88);
    });
  }

  root.userData = {
    movers,
    states: ['normal', 'warning', 'fault', 'off'],
    parts,
    setState: (s) => { state = s; drawLCD(); },
    setText: (id, text) => {
      if (id === 'asset') {
        tag.info.redraw((ctx, w, h) => {
          ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#323942'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
          ctx.fillStyle = '#2a3038'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('ASSET ID', 10, 22);
          ctx.font = 'bold 22px monospace'; ctx.fillText(String(text).slice(0, 12), 10, 48);
        });
      } else {
        customText = String(text).slice(0, 14);
        drawLCD();
      }
    },
    update: (dt) => {
      elapsed += dt;
      const blink = Math.sin(elapsed * 7) > 0;
      if (state === 'normal' || state === 'warning') {
        fanGrp.rotation.y += dt * (state === 'warning' ? 14 : 8);
      }
      if (state === 'off') setLED(led, PALETTE.charcoal, 0.05);
      else if (state === 'fault') setLED(led, PALETTE.red, blink ? 1.3 : 0.12);
      else if (state === 'warning') setLED(led, PALETTE.amber, blink ? 1.1 : 0.15);
      else setLED(led, PALETTE.green, 0.95);
    }
  };
  return root;
}

// ============================================================
// VIEWER SETUP
// ============================================================
