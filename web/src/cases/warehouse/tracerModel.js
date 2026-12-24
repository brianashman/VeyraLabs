// The cable tracer: a probe wand and the tone sender, built from code. Written by Gemini; split into two tools here.
import * as THREE from 'three'
const PALETTE = {
  charcoal:   0x2a3038,
  slateDark:  0x323942,
  slate:      0x404954,
  slateMid:   0x525d6b,
  slateLight: 0x6c7a89,
  steel:      0x8896a4,
  silver:     0xb6c0ca,
  offWhite:   0xd8dde3,
  cream:      0xe0dbd0,
  plasticDk:  0x3a414a,
  plasticLt:  0xcfd4da,
  blue:       0x3a70a8,
  blueLt:     0x62a0dc,
  cyan:       0x4ca8b8,
  yellow:     0xd4a63a,
  amber:      0xdc8c2c,
  orange:     0xcc6432,
  red:        0xb83c3c,
  green:      0x3c945c,
  brass:      0xb89a56,
  pcb:        0x2e5e46,
  glassTint:  0x7aa0b8,
  rubber:     0x2d333b
};

// ============================================================
// SHARED HELPERS
// ============================================================
function makeMat(color, roughness = 0.6, metalness = 0.2, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function makeGripTexture(baseHex = '#2d333b', bumpHex = '#48525e') {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = bumpHex;
  for (let y = 0; y < 128; y += 8) {
    for (let x = (y / 8) % 2 === 0 ? 0 : 4; x < 128; x += 8) {
      ctx.fillRect(x, y, 3, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

const _sharedGripBump = makeGripTexture('#363d47', '#5a6573');

function createSharedMaterials() {
  return {
    darkMetal:  makeMat(PALETTE.slateDark, 0.52, 0.58),
    midMetal:   makeMat(PALETTE.slateMid, 0.45, 0.62),
    lightMetal: makeMat(PALETTE.steel, 0.38, 0.72),
    silver:     makeMat(PALETTE.silver, 0.28, 0.85),
    charcoal:   makeMat(PALETTE.charcoal, 0.62, 0.22),
    plasticDk:  makeMat(PALETTE.plasticDk, 0.55, 0.08),
    plasticLt:  makeMat(PALETTE.plasticLt, 0.50, 0.05),
    offWhite:   makeMat(PALETTE.offWhite, 0.55, 0.04),
    cream:      makeMat(PALETTE.cream, 0.72, 0.02),
    rubber:     makeMat(PALETTE.rubber, 0.84, 0.02, { bumpMap: _sharedGripBump, bumpScale: 0.0012 }),
    blue:       makeMat(PALETTE.blue, 0.48, 0.14),
    blueLt:     makeMat(PALETTE.blueLt, 0.46, 0.12),
    cyan:       makeMat(PALETTE.cyan, 0.45, 0.14),
    yellow:     makeMat(PALETTE.yellow, 0.48, 0.12),
    amber:      makeMat(PALETTE.amber, 0.46, 0.14),
    orange:     makeMat(PALETTE.orange, 0.50, 0.12),
    red:        makeMat(PALETTE.red, 0.48, 0.12),
    green:      makeMat(PALETTE.green, 0.48, 0.14),
    brass:      makeMat(PALETTE.brass, 0.32, 0.82),
    pcb:        makeMat(PALETTE.pcb, 0.58, 0.18),
    slateDark:  makeMat(PALETTE.slateDark, 0.55, 0.12),
    slateMid:   makeMat(PALETTE.slateMid, 0.55, 0.12),
    glass:      makeMat(PALETTE.glassTint, 0.16, 0.12, { transparent: true, opacity: 0.38, depthWrite: false })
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

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2, hh = h / 2;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

function roundedBoxGeo(w, h, d, r = 0.004, bevel = 0.002, curveSegs = 3, bevelSegs = 2) {
  const b = Math.min(bevel, d * 0.35, w * 0.2, h * 0.2);
  const shape = roundedRectShape(Math.max(0.001, w - b * 2), Math.max(0.001, h - b * 2), Math.max(0.0005, r));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, d - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: bevelSegs,
    curveSegments: curveSegs
  });
  geo.center();
  return geo;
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
  rbox(w, h, d, r, bevel, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cs = 3, bs = 2) {
    this.add(roundedBoxGeo(w, h, d, r, bevel, cs, bs), mat, x, y, z, rx, ry, rz);
  }
  box(w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
  }
  cyl(rt, rb, h, seg, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rx, ry, rz);
  }
  torus(R, r, rs, ts, arc, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.add(new THREE.TorusGeometry(R, r, rs, ts, arc), mat, x, y, z, rx, ry, rz);
  }
  screw(r, h, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.cyl(r, r, h, 8, mat, x, y, z, rx, ry, rz);
  }
  build(parent, prefix = 'static') {
    let i = 0;
    for (const [mat, geos] of this.buckets.entries()) {
      const mesh = new THREE.Mesh(mergeGeos(geos), mat);
      mesh.name = `${prefix}_${i++}`;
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
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return { canvas: c, ctx, tex, redraw: (fn) => { fn(ctx, w, h); tex.needsUpdate = true; } };
}

function makeLabelMesh(wM, hM, info, emissive = false) {
  const mat = emissive
    ? new THREE.MeshStandardMaterial({
        map: info.tex, emissiveMap: info.tex, emissive: 0xffffff,
        emissiveIntensity: 0.72, roughness: 0.3, metalness: 0.05
      })
    : new THREE.MeshStandardMaterial({ map: info.tex, roughness: 0.62, metalness: 0.04 });
  return new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
}

function makeLED(r = 0.0025, color = PALETTE.green) {
  const mat = makeMat(color, 0.25, 0.1, { emissive: color, emissiveIntensity: 0.9 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.002, 10), mat);
  m.rotation.x = Math.PI / 2;
  return m;
}

function setLED(m, color, intensity) {
  m.material.color.setHex(color);
  m.material.emissive.setHex(color);
  m.material.emissiveIntensity = intensity;
}

function makeMover(object, kind, axis, from, to, initial = 0) {
  let val = Math.max(0, Math.min(1, initial));
  const apply = (v) => {
    val = Math.max(0, Math.min(1, v));
    const t = from + (to - from) * val;
    if (kind === 'slide') object.position[axis] = t;
    else object.rotation[axis] = t;
  };
  apply(val);
  return { object, kind, axis, from, to, set: apply, value: () => val };
}

function makeTip(parent, x, y, z, name = 'tip') {
  const tip = new THREE.Object3D();
  tip.name = name;
  tip.position.set(x, y, z);
  parent.add(tip);
  return tip;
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

// Shared cable tube helper
function makeCurveTube(points, radius, tubularSegs, radialSegs, mat) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
}

// ============================================================
// 1. createCableTracer (sender + wand probe)
// ============================================================
export function createCableTracer(THREE, options = {}) {
  const mats = createSharedMaterials();
  const root = new THREE.Group();
  root.name = 'cable_tracer';
  const batch = new StaticBatcher(), sent = new StaticBatcher();
  const sender = new THREE.Group();

  // Probe wand held at origin, working tip toward -Z
  batch.rbox(0.032, 0.028, 0.145, 0.008, 0.003, mats.yellow, 0, 0, -0.015, 0, 0, 0, 3, 2);
  batch.rbox(0.034, 0.024, 0.068, 0.006, 0.002, mats.rubber, 0, 0, 0.012, 0, 0, 0, 2, 1);
  // Grip ribs
  for (let i = 0; i < 6; i++) {
    batch.box(0.036, 0.022, 0.003, mats.charcoal, 0, 0, -0.016 + i * 0.011);
  }
  // Tapered probe nose + metallic tip pointing to -Z
  batch.cyl(0.005, 0.011, 0.048, 12, mats.plasticDk, 0, 0, -0.11, Math.PI / 2, 0, 0);
  batch.cyl(0.0018, 0.0035, 0.018, 10, mats.brass, 0, 0, -0.142, Math.PI / 2, 0, 0);
  // Screws
  for (const sx of [-0.01, 0.01]) {
    batch.screw(0.0022, 0.002, mats.silver, sx, -0.015, 0.04);
    batch.screw(0.0022, 0.002, mats.silver, sx, -0.015, -0.065);
  }

  // Tone generator (sender) docked alongside at +X
  sent.rbox(0.056, 0.028, 0.095, 0.007, 0.003, mats.blue, 0.062, -0.002, 0.01, 0, 0, 0, 3, 2);
  sent.box(0.046, 0.005, 0.052, mats.darkMetal, 0.062, 0.014, 0.015);
  // Sender test lead stub + alligator clip nub
  sent.add(makeCurveTube([[0.052, 0, -0.038], [0.048, -0.004, -0.068], [0.068, -0.006, -0.088]], 0.0022, 10, 6, mats.red), mats.red);
  sent.add(makeCurveTube([[0.072, 0, -0.038], [0.078, -0.004, -0.066], [0.092, -0.006, -0.082]], 0.0022, 10, 6, mats.charcoal), mats.charcoal);

  batch.build(root, 'tracer_probe');
  sent.build(sender, 'tracer_sender');

  // Movers: probe trigger button, sender tone switch, thumbwheel volume
  const probeBtn = new THREE.Mesh(roundedBoxGeo(0.014, 0.008, 0.024, 0.003, 0.001, 2, 1), mats.orange);
  probeBtn.position.set(0, 0.016, -0.042);
  root.add(probeBtn);

  const volWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12), mats.silver);
  volWheel.rotation.z = Math.PI / 2;
  volWheel.position.set(0.017, 0.002, -0.012);
  root.add(volWheel);

  const toneSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.009, 0.016), mats.yellow);
  toneSwitch.position.set(0.062, 0.018, 0.025);
  sender.add(toneSwitch);

  const ledProbe = makeLED(0.003, PALETTE.green);
  ledProbe.rotation.x = 0;
  ledProbe.position.set(0, 0.016, -0.072);
  const ledTone = makeLED(0.0028, PALETTE.amber);
  ledTone.rotation.x = 0;
  ledTone.position.set(0.062, 0.018, -0.012);
  root.add(ledProbe);
  sender.add(ledTone);

  const lbl = makeCanvasLabel(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4a63a'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#e8edf2'; ctx.font = 'bold 28px monospace'; ctx.fillText('TONE GEN', 18, 48);
    ctx.fillStyle = '#62d48c'; ctx.font = '22px monospace'; ctx.fillText('CONT / TRACE', 18, 92);
  });
  const lblMesh = makeLabelMesh(0.038, 0.019, lbl);
  lblMesh.rotation.x = -Math.PI / 2;
  lblMesh.position.set(0.062, 0.0172, 0.015);
  sender.add(lblMesh);
  for (const part of sender.children) part.position.x -= 0.062;

  const movers = {
    probeButton: makeMover(probeBtn, 'slide', 'y', 0.016, 0.012, 0),
    volumeWheel: makeMover(volWheel, 'turn', 'x', 0, Math.PI, 0.5),
    toneSwitch: makeMover(toneSwitch, 'slide', 'z', 0.025, 0.008, 0)
  };
  const tip = makeTip(root, 0, 0, -0.151);

  let state = 'off';
  function setState(s) {
    state = s;
    if (s === 'off') { setLED(ledProbe, PALETTE.charcoal, 0.04); setLED(ledTone, PALETTE.charcoal, 0.04); movers.probeButton.set(0); movers.toneSwitch.set(0); }
    else if (s === 'tone') { setLED(ledProbe, PALETTE.green, 0.3); setLED(ledTone, PALETTE.amber, 1.0); movers.toneSwitch.set(1); }
    else if (s === 'signalStrong') { setLED(ledProbe, PALETTE.green, 1.2); setLED(ledTone, PALETTE.amber, 1.0); movers.probeButton.set(1); movers.toneSwitch.set(1); }
    else if (s === 'short') { setLED(ledProbe, PALETTE.red, 1.2); setLED(ledTone, PALETTE.red, 1.0); }
  }
  setState('off');

  root.userData = {
    movers, states: ['off', 'tone', 'signalStrong', 'short'], setState,
    setText: (id, text) => {
      lbl.redraw((ctx, w, h) => {
        ctx.fillStyle = '#2a3038'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#d4a63a'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = '#e8edf2'; ctx.font = 'bold 26px monospace'; ctx.fillText(String(text).slice(0, 11), 18, 72);
      });
    },
    tip
  };
  return { probe: root, sender };
}


export default createCableTracer
