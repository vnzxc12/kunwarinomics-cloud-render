// chars.js — 3D toy-style characters for the What-If channel.
// Big sphere head + painted face (expressions, talking mouth), sculpted hair, thin limbs, ball hands, pill shoes.
// Usage: const c = makeChar({ hair:'curly', hairCol:'#2a1a12', skin:'#8a5a3c', shirt:'#d23a30', trim:'#2f9a52', number:'7' });
//        scene.add(c.root); c.pose('wave', { t }); c.face('grin', { talk: 0.6, blush: 1 });
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const R = 0.3;                       // head radius (m)
const LIMB = 0.03;                   // bare limb radius
const UP_ARM = 0.27, FORE = 0.25, THIGH = 0.33, SHIN = 0.31;
const WAIST = 0.811, TORSO = 0.5, NECK = 0.07;

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, ...o });
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const ctex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------------- hair: sculpted locks with deep grooves + glossy highlight ----------------
// fine strand texture (multiplied over the hair colour + used as bump)
const strandT = (() => { const [c, g] = cvs(512, 512); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i++) { const x = rnd() * 512, y = rnd() * 512, l = 30 + rnd() * 90; g.strokeStyle = rnd() < 0.55 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.22)'; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - 0.5) * 8, y + l / 2, x + (rnd() - 0.5) * 6, y + l); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t; })();
const hairMat = (col) => { const m = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.42, bumpMap: strandT, bumpScale: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  // darken deep in the grooves (vertex colour written by ridge())
  m.vertexColors = true; return m; };

// small organic wobble
function lump(geo, amp = 0.012, f = 9, s = 0) { const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize();
    const d = amp * (Math.sin(n.x * f + s) * Math.cos(n.y * f * 1.3 + s * 2) + Math.sin(n.z * f * 0.9 + n.y * 4 + s)); v.addScaledVector(n, d); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); return geo; }
// locks: rounded bundles separated by sharp grooves. axis 'y' = locks fall from the crown, 'z' = locks sweep front-to-back.
function ridge(geo, amp = 0.02, k = 16, axis = 'y', twist = 0) { const p = geo.attributes.position, v = new THREE.Vector3(), c = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize();
    const th = axis === 'y' ? Math.atan2(n.x, n.z) + n.y * twist : axis === 'x' ? Math.atan2(n.z, n.y) + n.x * twist : Math.atan2(n.x, n.y) + n.z * twist; const an = axis === 'y' ? n.y : axis === 'x' ? n.x : n.z; const fade = Math.sqrt(Math.max(0, 1 - an * an));
    const lock = Math.sqrt(Math.abs(Math.sin(th * k / 2)));                 // 0 in the groove, 1 on the lock
    v.addScaledVector(n, amp * (lock - 0.6) * (0.35 + 0.65 * fade)); p.setXYZ(i, v.x, v.y, v.z); const sh = 0.5 + 0.5 * (lock * fade + (1 - fade)); c.push(sh, sh, sh); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.computeVertexNormals(); return geo; }
function strandGeo(pts, r0, r1, o = {}) { const { k = 7, amp = 0.28, radial = 18, seg = 28, rootC = 0.72, tipC = 1.12, flat = 1, taper = 0.8 } = o;
  const cur = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); const fr = cur.computeFrenetFrames(seg, false); const P = [], C = [], I = [], v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { const t = i / seg, c = cur.getPointAt(t), N = fr.normals[i], Bn = fr.binormals[i]; const r = r1 + (r0 - r1) * Math.pow(1 - t, taper);
    for (let j = 0; j <= radial; j++) { const a = (j / radial) * Math.PI * 2, gv = Math.sqrt(Math.abs(Math.sin(a * k / 2))), rr = r * (1 + amp * (gv - 0.6));
      v.copy(c).addScaledVector(N, Math.cos(a) * rr * flat).addScaledVector(Bn, Math.sin(a) * rr); P.push(v.x, v.y, v.z); const sh = (rootC + (tipC - rootC) * t) * (0.6 + 0.4 * gv); C.push(sh, sh, sh); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }
const solid = (geo) => { if (!geo.attributes.color) { const n = geo.attributes.position.count; geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(1), 3)); } return geo; };
const shell = (r, phiS, phiL, thS, thL, seg = 72) => new THREE.SphereGeometry(r, seg, Math.max(8, seg / 2), phiS, phiL, thS, thL);
const FRONT = Math.PI / 2;           // phi that faces +z

let P_TIE = '#e0457b';
function buildHair(style, col, tie) { P_TIE = tie || '#e0457b';
  const g = new THREE.Group(), m = hairMat(col); const add = (geo, x = 0, y = 0, z = 0) => { const h = new THREE.Mesh(solid(geo), m); h.position.set(x, y, z); h.castShadow = true; h.receiveShadow = true; h.userData.hair = true; g.add(h); return h; };
  const cap = (thL = 1.25, tilt = -0.42, r = R * 1.05, k = 18, amp = 0.022) => { const c = add(ridge(lump(shell(r, 0, Math.PI * 2, 0, thL), 0.004, 10, rnd() * 9), amp, k, 'y')); c.rotation.x = tilt; c.userData.noOutline = true; return c; };
  const back = (thL = 1.95, r = R * 1.045, k = 22) => { const b = add(ridge(shell(r, FRONT + 0.95, Math.PI * 2 - 1.9, 0.5, thL), 0.02, k, 'y')); b.userData.noOutline = true; b.material = b.material.clone(); b.material.side = THREE.DoubleSide; return b; };
  const swoop = (r, sx, sy, sz, x, y, z, rx = -0.25, k = 9, amp = 0.04) => { const h = add(ridge(new THREE.SphereGeometry(r, 72, 40), amp, k, 'z', 0.6)); h.scale.set(sx, sy, sz); h.position.set(x, y, z); h.rotation.x = rx; return h; };
  const curl = (r, x, y, z) => { const h = add(ridge(new THREE.SphereGeometry(r, 40, 24), r * 0.28, 7, 'y', 2.2)); h.position.set(x, y, z); h.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); return h; };
  switch (style) {
    case 'buzz': cap(1.2, -0.45, R * 1.02, 40, 0.006); break;
    case 'short': cap(1.3, -0.4, R * 1.05); back(1.35); swoop(R * 0.5, 1.5, 0.55, 1.15, 0, R * 0.86, R * 0.25, -0.35, 8, 0.03); break;
    case 'pomp': cap(1.3, -0.35, R * 1.05); back(1.45); swoop(R * 0.72, 1.42, 0.72, 1.3, 0, R * 0.8, R * 0.02, -0.2, 9, 0.045); break;
    case 'curly': { cap(1.3, -0.38, R * 1.05, 20, 0.015); back(1.3);
      for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI * 2, th = Math.pow(rnd(), 0.8) * 1.3; const dir = new THREE.Vector3(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a));
        dir.applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.38); if (dir.z > 0.5 && dir.y < 0.8) continue; curl(0.06 + rnd() * 0.035, ...dir.multiplyScalar(R * 1.06).toArray()); } break; }
    case 'curlsLong': { cap(1.3, -0.3, R * 1.06, 16, 0.025); back(1.9, R * 1.06);
      for (let i = 0; i < 26; i++) { const a = FRONT + 1.05 + (i / 25) * (Math.PI * 2 - 2.1), lvl = i % 3; const rr = R * (1.02 + lvl * 0.06);
        curl(0.095 + rnd() * 0.03, -Math.cos(a) * rr * 0.98, R * (0.15 - lvl * 0.42), Math.sin(a) * rr * 0.9 - 0.02); } break; }
    case 'afro': { const a = add(ridge(lump(new THREE.SphereGeometry(R * 1.34, 64, 40), 0.03, 7, 3), 0.02, 26, 'y', 1.5)); a.position.set(0, R * 0.4, -R * 0.4); a.scale.set(1, 0.92, 0.95); cap(1.25, -0.35, R * 1.04, 24, 0.01); break; }
    case 'spiky': { cap(1.3, -0.35, R * 1.05); back(1.3);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + rnd() * 0.3, th = 0.25 + rnd() * 0.75; const dir = new THREE.Vector3(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)).applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.3);
        if (dir.z > 0.5) dir.z *= 0.4; dir.normalize(); const cone = new THREE.ConeGeometry(0.06, 0.16 + rnd() * 0.08, 10); cone.translate(0, 0.08, 0); const h = add(cone, ...dir.clone().multiplyScalar(R * 0.98).toArray()); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.add(new THREE.Vector3(0, 0.5, -0.2)).normalize()); } break; }
    case 'long': { cap(1.3, -0.3, R * 1.06); back(2.2, R * 1.06);
      const dr = ridge(new THREE.CylinderGeometry(R * 1.02, R * 1.15, 0.42, 72, 6, true, 1.15, Math.PI * 2 - 2.3), 0.018, 30, 'y'); const dm0 = add(dr, 0, -R * 0.95, -0.01); dm0.material = dm0.material.clone(); dm0.material.side = THREE.DoubleSide; dm0.userData.noOutline = true; break; }
    case 'bob': { cap(1.3, -0.32, R * 1.07); back(2.15, R * 1.08, 24); break; }
    case 'bun': { cap(1.25, -0.42, R * 1.04, 22, 0.016); back(1.4); const b = add(ridge(new THREE.SphereGeometry(0.125, 48, 28), 0.018, 10, 'y', 2)); b.position.set(0, R * 0.95, -R * 0.45); break; }
    case 'ponytail': { cap(1.25, -0.42, R * 1.04, 20, 0.016); back(1.45); add(new THREE.SphereGeometry(0.05, 16, 10), 0, R * 0.35, -R * 1.02);
      const pt = ridge(new THREE.CapsuleGeometry(0.08, 0.32, 8, 32), 0.012, 10, 'y'); const p = add(pt, 0, R * 0.05, -R * 1.2); p.rotation.x = 0.45; break; }
    case 'locs': { cap(1.3, -0.35, R * 1.06, 30, 0.012);
      for (let i = 0; i < 22; i++) { const a = FRONT + 1.25 + (i / 21) * (Math.PI * 2 - 2.5); const th = 0.55 + rnd() * 0.5; const dir = new THREE.Vector3(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a));
        const len = 0.18 + rnd() * 0.12, cg = new THREE.CapsuleGeometry(0.03, len, 4, 10); cg.translate(0, -len / 2, 0); const h = add(cg, ...dir.clone().multiplyScalar(R * 1.0).toArray()); h.rotation.set(-dir.z * 0.5, 0, dir.x * 0.5); }
      for (let i = 0; i < 14; i++) { const a = rnd() * Math.PI * 2, th = rnd() * 0.9; const dir = new THREE.Vector3(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)).applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.35); if (dir.z > 0.6) continue;
        const cg = new THREE.CapsuleGeometry(0.032, 0.08, 4, 10); const h = add(cg, ...dir.clone().multiplyScalar(R * 1.08).toArray()); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); } break; }
    case 'messy': { // tousled fluffy fringe: volume on top, tufts falling on the forehead
      cap(1.3, -0.35, R * 1.06, 14, 0.03); back(1.3);
      for (let i = 0; i < 14; i++) { const a = -1.5 + rnd() * 3.0, th = 0.1 + rnd() * 0.85; const d = new THREE.Vector3(Math.sin(th) * Math.sin(a) * 0.95, Math.cos(th), Math.sin(th) * Math.cos(a) * 0.7 + 0.15).normalize();
        const h = swoop(R * (0.36 + rnd() * 0.1), 1.0, 0.62, 1.4, d.x * R * 1.02, d.y * R * 1.04, d.z * R * 1.0 - 0.01, -0.35 + rnd() * 0.6, 7, 0.04); h.rotation.y = (rnd() - 0.5) * 1.6; h.rotation.z = (rnd() - 0.5) * 0.8; }
      for (let i = 0; i < 7; i++) { const x = (i / 6 - 0.5) * R * 1.25 + (rnd() - 0.5) * 0.03, dx = (rnd() - 0.5) * R * 0.35, y0 = R * (0.86 - Math.abs(x) * 0.8), lift = rnd() * 0.06;
        add(strandGeo([[x * 0.8, y0, R * 0.45], [x, y0 + 0.02, R * 0.85], [x + dx * 0.6, R * 0.62 + lift, R * 1.05], [x + dx, R * 0.42 + lift, R * 1.02]], 0.05 + rnd() * 0.015, 0.008, { k: 5, rootC: 0.75, tipC: 1.2, flat: 0.6 })); } break; }
    case 'longPart': { // long sleek straight hair, middle part, face-framing layers
      const c = add(ridge(lump(shell(R * 1.055, 0, Math.PI * 2, 0, 1.32), 0.003, 10, 2), 0.014, 30, 'x')); c.rotation.x = -0.22; back(2.25, R * 1.06, 34);
      const dr = ridge(new THREE.CylinderGeometry(R * 1.06, R * 1.12, 0.62, 72, 8, true, 1.2, Math.PI * 2 - 2.4), 0.012, 44, 'y'); const dm = add(dr, 0, -R * 1.25, -0.015); dm.material = dm.material.clone(); dm.material.side = THREE.DoubleSide; dm.userData.noOutline = true;
      for (const sd of [-1, 1]) { for (let k = 0; k < 3; k++) { const o = k * 0.05;
        add(strandGeo([[sd * R * 0.12, R * 1.03, R * 0.3], [sd * R * (0.55 + o), R * 0.85, R * 0.62], [sd * R * (0.9 + o), R * 0.3, R * 0.5 - o], [sd * R * (0.98 + o), -R * 0.5, R * 0.42 - o], [sd * R * (0.92 + o * 2), -R * 1.4, R * 0.42 - o], [sd * R * (0.85 + o * 2), -R * 2.15, R * 0.3 - o]], 0.06, 0.014, { k: 8, amp: 0.2, rootC: 0.78, tipC: 1.15, flat: 0.55, taper: 0.4 })); } } break; }
    case 'pony': case 'ponytail': { // high ponytail: sleek cap pulled back to a tie, thick tail swinging down
      const c = add(ridge(shell(R * 1.04, 0, Math.PI * 2, 0, 1.38), 0.008, 30, 'z')); c.rotation.x = -0.38; back(1.5, R * 1.04, 26);
      const tie = add(new THREE.TorusGeometry(0.055, 0.018, 10, 24), 0, R * 0.8, -R * 0.82); tie.rotation.x = 0.9; tie.material = std({ color: P_TIE, roughness: 0.4 });
      add(strandGeo([[0, R * 0.78, -R * 0.78], [0, R * 0.98, -R * 1.12], [0, R * 0.72, -R * 1.45], [0, R * 0.1, -R * 1.55], [0, -R * 0.55, -R * 1.42], [0, -R * 1.05, -R * 1.25]], 0.085, 0.016, { k: 9, amp: 0.3, rootC: 0.8, tipC: 1.15 })); break; }
    case 'lowPony': { const c = add(ridge(shell(R * 1.045, 0, Math.PI * 2, 0, 1.42), 0.008, 30, 'z')); c.rotation.x = -0.15; back(1.9, R * 1.045, 26);
      const tie = add(new THREE.TorusGeometry(0.05, 0.017, 10, 24), 0, -R * 0.35, -R * 0.98); tie.rotation.x = 0.25; tie.material = std({ color: P_TIE, roughness: 0.4 });
      add(strandGeo([[0, -R * 0.3, -R * 0.95], [0, -R * 0.55, -R * 1.12], [0, -R * 1.1, -R * 1.12], [0, -R * 1.7, -R * 0.98]], 0.075, 0.016, { k: 9, amp: 0.3, rootC: 0.8, tipC: 1.15 })); break; }
    case 'pigtails': { const c = add(ridge(lump(shell(R * 1.045, 0, Math.PI * 2, 0, 1.4), 0.003, 10, 6), 0.014, 30, 'x')); c.rotation.x = -0.25; back(1.55, R * 1.045, 26);
      for (const sd of [-1, 1]) { const tie = add(new THREE.TorusGeometry(0.045, 0.016, 10, 24), sd * R * 0.92, R * 0.35, -R * 0.25); tie.rotation.y = Math.PI / 2; tie.material = std({ color: P_TIE, roughness: 0.4 });
        add(strandGeo([[sd * R * 0.9, R * 0.36, -R * 0.25], [sd * R * 1.25, R * 0.42, -R * 0.3], [sd * R * 1.45, R * 0.1, -R * 0.32], [sd * R * 1.45, -R * 0.5, -R * 0.25], [sd * R * 1.3, -R * 0.95, -R * 0.15]], 0.07, 0.014, { k: 8, amp: 0.3, rootC: 0.8, tipC: 1.15 })); } break; }
    case 'curtain': { // centre-parted curtain fringe, tousled, falls to the brow at the sides
      cap(1.32, -0.36, R * 1.058, 16, 0.026); back(1.5, R * 1.05, 20);
      for (const sd of [-1, 1]) for (let k = 0; k < 5; k++) { const o = k / 4, lift = (k % 2) * 0.02;
        add(strandGeo([[sd * R * 0.04, R * 1.02, R * 0.12], [sd * R * (0.2 + o * 0.25), R * (0.98 - o * 0.05) + lift, R * 0.55], [sd * R * (0.45 + o * 0.35), R * (0.72 - o * 0.12), R * (0.86 - o * 0.2)], [sd * R * (0.62 + o * 0.38), R * (0.42 - o * 0.1), R * (0.82 - o * 0.32)]], 0.075 - o * 0.008, 0.016, { k: 6, amp: 0.3, rootC: 0.85, tipC: 1.08, flat: 0.55, taper: 0.7 })); }
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.4, th = 0.25 + (i % 3) * 0.2; const d = new THREE.Vector3(Math.sin(th) * Math.sin(a), Math.cos(th), -Math.abs(Math.sin(th) * Math.cos(a)) * 0.7 - 0.1).normalize();
        const h = swoop(R * 0.3, 1.0, 0.55, 1.35, d.x * R * 1.0, d.y * R * 1.0, d.z * R * 1.0, 0.3, 7, 0.035); h.rotation.y = (i - 4) * 0.25; } break; }
    case 'bald': break;
  }
  return g;
}

// ---------------- ink outline (inverted hull), like the reference's character line ----------------
const outlineMat = new THREE.MeshBasicMaterial({ color: '#1b1411', side: THREE.BackSide });
outlineMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.0085;'); };
function addOutline(root) { const list = []; root.traverse((m) => { if (m.isMesh && !m.userData.noOutline) list.push(m); });
  for (const m of list) { const o = new THREE.Mesh(m.geometry, outlineMat); o.userData.noAO = true; o.userData.noOutline = true; o.castShadow = false; m.add(o); } }

// ---------------- face (painted on a sphere cap in front of the head) ----------------
const FW = 1.9, FH = 1.75;  // angular size of the face cap (rad)
function drawFace(g, expr, o = {}) {
  const S = 512; g.clearRect(0, 0, S, S); const ink = window.SIL ? '#f4f2ee' : '#17120f';
  const ex = [196, 316], ey = 236, talk = Math.max(0, Math.min(1, o.talk || 0));
  g.lineCap = 'round'; g.lineJoin = 'round';
  const BL = o.blink ? 0.13 : 1, GX = (o.gaze ? o.gaze[0] : 0) * 9, GY = (o.gaze ? o.gaze[1] : 0) * 7;
  const oval = (x, y, rx, ry) => { x += GX; y += GY; ry *= BL; g.fillStyle = ink; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.283); g.fill(); if (BL < 1) return; g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(x - rx * 0.3, y - ry * 0.38, rx * 0.32, ry * 0.22, 0, 0, 6.283); g.fill(); };
  const arc = (x, y, w, up = 1, lw = 11) => { g.strokeStyle = ink; g.lineWidth = lw; g.beginPath(); g.arc(x, y + up * w * 0.35, w * 0.55, up > 0 ? Math.PI * 1.15 : Math.PI * 0.15, up > 0 ? Math.PI * 1.85 : Math.PI * 0.85); g.stroke(); };
  const brow = (x, y, ang, lw = 9, w = 30) => { g.strokeStyle = ink; g.lineWidth = lw; g.beginPath(); g.moveTo(x - w * Math.cos(ang), y - w * Math.sin(ang)); g.lineTo(x + w * Math.cos(ang), y + w * Math.sin(ang)); g.stroke(); };
  const mouth = (kind) => { const mx = 256, my = 330;
    if (talk > 0.05 && !['laugh', 'shock', 'scream'].includes(kind)) { const sh = o.tshape ?? 0.5, h = 10 + talk * 34 * (0.7 + 0.5 * sh), w = 18 + talk * 8 + 22 * (1 - sh); g.fillStyle = '#3a1410'; g.beginPath(); g.ellipse(mx, my + h * 0.3, w, h, 0, 0, 6.283); g.fill(); g.fillStyle = '#d0524a'; g.beginPath(); g.ellipse(mx, my + h * 0.85, w * 0.6, h * 0.35, 0, 0, 6.283); g.fill(); return; }
    g.strokeStyle = ink; g.lineWidth = 9; g.fillStyle = '#3a1410';
    switch (kind) {
      case 'happy': g.beginPath(); g.moveTo(mx - 40, my - 10); g.lineTo(mx + 40, my - 10); g.quadraticCurveTo(mx + 36, my + 36, mx, my + 36); g.quadraticCurveTo(mx - 36, my + 36, mx - 40, my - 10); g.fill(); g.fillStyle = '#d0524a'; g.beginPath(); g.ellipse(mx, my + 22, 18, 9, 0, 0, 6.283); g.fill(); break;
      case 'annoyed': g.beginPath(); g.moveTo(mx - 26, my + 6); g.lineTo(mx + 22, my + 2); g.stroke(); break;
      case 'determined': g.beginPath(); g.moveTo(mx - 28, my + 4); g.quadraticCurveTo(mx, my + 14, mx + 28, my - 2); g.stroke(); break;
      case 'smile': case 'grin': g.beginPath(); g.arc(mx, my - 22, 40, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); break;
      case 'smug': g.beginPath(); g.moveTo(mx - 30, my + 2); g.quadraticCurveTo(mx + 5, my + 16, mx + 36, my - 10); g.stroke(); break;
      case 'laugh': g.beginPath(); g.moveTo(mx - 44, my - 8); g.lineTo(mx + 44, my - 8); g.quadraticCurveTo(mx + 40, my + 50, mx, my + 50); g.quadraticCurveTo(mx - 40, my + 50, mx - 44, my - 8); g.fill(); g.fillStyle = '#d0524a'; g.beginPath(); g.ellipse(mx, my + 34, 22, 12, 0, 0, 6.283); g.fill(); g.fillStyle = '#fff'; g.fillRect(mx - 36, my - 8, 72, 10); break;
      case 'shock': case 'scream': { const h = kind === 'scream' ? 44 : 26 + talk * 10; g.beginPath(); g.ellipse(mx, my + 10, h * 0.7, h, 0, 0, 6.283); g.fill(); g.fillStyle = '#d0524a'; g.beginPath(); g.ellipse(mx, my + 10 + h * 0.55, h * 0.45, h * 0.3, 0, 0, 6.283); g.fill(); break; }
      case 'worried': case 'sad': g.beginPath(); g.arc(mx, my + 30, 32, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); break;
      case 'angry': g.beginPath(); g.moveTo(mx - 30, my + 8); g.lineTo(mx + 30, my + 8); g.stroke(); break;
      case 'nervous': g.beginPath(); g.moveTo(mx - 34, my); for (let k = 1; k <= 6; k++) g.lineTo(mx - 34 + k * 11.3, my + (k % 2 ? -8 : 6)); g.stroke(); break;
      default: g.beginPath(); g.moveTo(mx - 22, my + 2); g.quadraticCurveTo(mx, my + 10, mx + 22, my + 2); g.stroke();
    } };
  const ER = 19, EH = 26;
  switch (expr) {
    case 'grin': case 'laugh': arc(ex[0], ey, 46); arc(ex[1], ey, 46); break;
    case 'shock': case 'scream': for (const x of ex) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, ey, 30, 36 * BL, 0, 0, 6.283); g.fill(); g.strokeStyle = ink; g.lineWidth = 6; g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(x, ey + 4, 11, 0, 6.283); g.fill(); } brow(ex[0], ey - 66, -0.12); brow(ex[1], ey - 66, 0.12); break;
    case 'smug': for (const x of ex) { oval(x, ey + 4, ER, EH * 0.8); g.fillStyle = '#00000000'; } g.save(); g.globalCompositeOperation = 'destination-out'; g.fillRect(150, ey - 40, 220, 34); g.restore(); g.strokeStyle = ink; g.lineWidth = 9; for (const x of ex) { g.beginPath(); g.moveTo(x - 26, ey - 6); g.lineTo(x + 26, ey - 6); g.stroke(); } brow(ex[0], ey - 52, 0.1); brow(ex[1], ey - 60, 0.3); break;
    case 'worried': case 'sad': oval(ex[0], ey, ER, EH); oval(ex[1], ey, ER, EH); brow(ex[0], ey - 50, -0.35); brow(ex[1], ey - 50, 0.35); break;
    case 'angry': oval(ex[0], ey + 4, ER, EH * 0.85); oval(ex[1], ey + 4, ER, EH * 0.85); brow(ex[0], ey - 40, 0.42, 11); brow(ex[1], ey - 40, -0.42, 11); break;
    case 'nervous': oval(ex[0], ey, ER * 0.8, EH * 0.8); oval(ex[1], ey, ER * 0.8, EH * 0.8); brow(ex[0], ey - 48, -0.3); brow(ex[1], ey - 48, 0.3); g.fillStyle = '#8fd0ff'; g.beginPath(); g.ellipse(372, 188, 11, 17, 0, 0, 6.283); g.fill(); break;
    case 'wink': oval(ex[0], ey, ER, EH); arc(ex[1], ey, 46); break;
    case 'happy': oval(ex[0], ey, ER, EH); oval(ex[1], ey, ER, EH); brow(ex[0], ey - 58, -0.15); brow(ex[1], ey - 58, 0.15); break;
    case 'annoyed': oval(ex[0], ey + 6, ER, EH * 0.75); oval(ex[1], ey + 6, ER, EH * 0.75); g.save(); g.globalCompositeOperation = 'destination-out'; g.fillRect(150, ey - 40, 220, 38); g.restore(); g.strokeStyle = ink; g.lineWidth = 9; for (const x of ex) { g.beginPath(); g.moveTo(x - 26, ey - 3); g.lineTo(x + 26, ey - 3); g.stroke(); } break;
    case 'determined': oval(ex[0], ey + 2, ER, EH * 0.9); oval(ex[1], ey + 2, ER, EH * 0.9); brow(ex[0], ey - 44, 0.32, 11); brow(ex[1], ey - 44, -0.32, 11); break;
    case 'closed': arc(ex[0], ey + 20, 46, -1); arc(ex[1], ey + 20, 46, -1); break;
    default: { oval(ex[0], ey, ER, EH); oval(ex[1], ey, ER, EH); }
  }
  if (o.blush) { g.fillStyle = 'rgba(255,90,110,.35)'; for (const x of [150, 362]) { g.beginPath(); g.ellipse(x, 296, 34, 16, 0, 0, 6.283); g.fill(); } }
  mouth(expr);
}

// ---------------- clothes textures ----------------
function shirtTex({ shirt, trim, number, stripe, logo }) {
  const [c, g] = cvs(1024, 512); g.fillStyle = shirt; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 4000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.04)'; g.fillRect(rnd() * 1024, rnd() * 512, 2, 2); }
  if (trim) { g.fillStyle = trim; g.fillRect(0, 486, 1024, 26); }
  if (stripe) { g.fillStyle = stripe; g.fillRect(0, 200, 1024, 50); }
  // lathe u: 0 = -z side? -> u=0.75 faces +z (front) for LatheGeometry (x = r sin(phi), z = r cos(phi)) => front (+z) at u = 0
  const label = (u, txt, size, col) => { g.fillStyle = col; g.font = `900 ${size}px "DejaVu Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const k of [-1, 0, 1]) g.fillText(txt, (u + k) * 1024, 250); };
  if (number) { label(0.5, number, 190, trim || '#ffffff'); label(0.0, number, 90, trim || '#ffffff'); }
  if (logo) label(0.0, logo, 70, trim || '#fff');
  return ctex(c);
}

// ---------------- the character ----------------
export function makeChar(o = {}) {
  if (window.SIL) { o = { ...o, skin: '#1c1c20', hairCol: '#141417', shirt: '#1c1c20', trim: null, number: null, pants: '#1c1c20', shoes: '#1c1c20', sole: '#26262b', socks: null }; }
  const P = { skin: '#f0c9a8', hair: 'short', hairCol: '#2a1c14', shirt: '#3a7bd5', trim: null, pants: '#2c3446', pantsStyle: 'jeans', shoes: '#f4f4f2', sole: '#d8d8d8', number: null, stripe: null, logo: null, hood: false, scale: 1, ...o };
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const skinM = std({ color: P.skin, roughness: 0.55 }), pantsM = std({ color: P.pants, roughness: 0.8 }), shoeM = std({ color: P.shoes, roughness: 0.45 }), soleM = std({ color: P.sole, roughness: 0.7 });
  const shirtM = std({ map: shirtTex(P), roughness: 0.75 }), sleeveM = std({ color: P.shirt, roughness: 0.75 });
  const mesh = (geo, mat, par) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; par.add(m); return m; };
  const limb = (len, r, mat) => { const g = new THREE.CapsuleGeometry(r, len, 4, 12); g.translate(0, -len / 2, 0); return new THREE.Mesh(g, mat); };

  // hips / torso
  const hips = new THREE.Group(); hips.position.y = WAIST; body.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  const prof = [[0, -0.06], [0.15, -0.06], [0.165, 0.02], [0.17, 0.18], [0.185, 0.34], [0.19, 0.42], [0.165, 0.48], [0.1, 0.515], [0.05, 0.52]].map(([r, y]) => new THREE.Vector2(r, y));
  const tg = new THREE.LatheGeometry(prof, 40); tg.scale(1, 1, 0.74); const torso = mesh(tg, shirtM, spine);
  const waistband = mesh(new THREE.CylinderGeometry(0.153, 0.15, 0.13, 32).scale(1, 1, 0.74), pantsM, hips); waistband.position.y = -0.07;
  if (P.trim) { const col = mesh(new THREE.TorusGeometry(0.07, 0.022, 10, 28).rotateX(Math.PI / 2).scale(1, 1, 0.9), std({ color: P.trim, roughness: 0.7 }), spine); col.position.y = 0.505; }
  if (P.hood) { const hg = new THREE.TorusGeometry(0.135, 0.055, 14, 32, Math.PI * 1.25); hg.rotateZ(-Math.PI * 0.125); hg.rotateX(Math.PI / 2); hg.rotateY(Math.PI); hg.scale(1, 0.8, 0.85);
    const h = mesh(hg, sleeveM, spine); h.position.set(0, 0.5, -0.02);
    for (const s of [-1, 1]) { const st = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 6), std({ color: '#f2f2f2' }), spine); st.position.set(s * 0.04, 0.42, 0.135); } }
  // neck + head
  const neck = mesh(new THREE.CylinderGeometry(0.035, 0.04, NECK + 0.06, 12), skinM, spine); neck.position.y = TORSO + NECK / 2;
  const head = new THREE.Group(); head.position.y = TORSO + NECK + R * 0.86; spine.add(head);
  mesh(new THREE.SphereGeometry(R, 48, 32), skinM, head);
  const [fc, fg] = cvs(512, 512); const faceT = ctex(fc);
  const faceM = new THREE.MeshStandardMaterial({ map: faceT, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false });
  const fm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.003, 48, 32, FRONT - FW / 2, FW, Math.PI / 2 - FH / 2 + 0.06, FH), faceM); fm.renderOrder = 2; head.add(fm); fm.userData.noAO = true; fm.userData.noOutline = true;
  const hair = buildHair(P.hair, P.hairCol, P.tie); head.add(hair);
  // arms (shoulder pivots)
  const arm = (s) => { const sh = new THREE.Group(); sh.position.set(s * 0.19, 0.43, 0); spine.add(sh);
    const up = limb(UP_ARM, LIMB, skinM); up.castShadow = true; sh.add(up);
    const shoulderBall = mesh(new THREE.SphereGeometry(0.066, 20, 14), sleeveM, spine); shoulderBall.position.set(s * 0.165, 0.425, 0); shoulderBall.scale.set(1, 0.85, 0.9);
    const slv = new THREE.Group(); slv.position.copy(sh.position); spine.add(slv); const sl = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.15, 16), sleeveM, slv); sl.position.y = -0.045;
    if (P.sleeves === 'long') { const ls = mesh(new THREE.CylinderGeometry(0.045, 0.05, UP_ARM, 12), sleeveM, sh); ls.position.y = -UP_ARM / 2; }
    const el = new THREE.Group(); el.position.y = -UP_ARM; sh.add(el); const fa = limb(FORE, LIMB, skinM); fa.castShadow = true; el.add(fa);
    if (P.sleeves === 'long') { const lf = mesh(new THREE.CylinderGeometry(0.042, 0.045, FORE * 0.85, 12), sleeveM, el); lf.position.y = -FORE * 0.42; }
    const hand = mesh(new THREE.SphereGeometry(0.058, 20, 14), skinM, el); hand.position.y = -FORE - 0.04;
    let phone = null, props = {}; if (s < 0) { phone = new THREE.Group(); phone.position.set(0, 0.215, 0.25); phone.rotation.set(-0.75, Math.PI, 0); spine.add(phone);
      const caseM = std({ color: P.phoneCol || '#2f6fd0', roughness: 0.35 }); mesh(new RoundedBoxGeometry(0.12, 0.21, 0.018, 3, 0.012), caseM, phone);
      const lens = mesh(new RoundedBoxGeometry(0.045, 0.045, 0.01, 2, 0.01), std({ color: '#1b1d22', roughness: 0.3 }), phone); lens.position.set(0.025, 0.07, -0.012);
      for (const [lx, ly] of [[0.015, 0.08], [0.015, 0.06], [0.035, 0.08]]) { const c = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 12).rotateX(Math.PI / 2), std({ color: '#0d0e11', metalness: 0.6, roughness: 0.2 }), phone); c.position.set(lx, ly, -0.018); c.userData.noOutline = true; }
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.108, 0.195), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#bfe0ff', emissiveIntensity: 1.6 })); scr.position.z = 0.0095; scr.userData.noOutline = true; phone.add(scr);
      const glow = new THREE.PointLight('#bfe0ff', 0.12, 0.6, 2); glow.position.set(0, 0.12, 0.1); phone.add(glow); phone.visible = false;
      const cardM = std({ color: '#c49a62', roughness: 0.85 }), tapeM = std({ color: '#a87c48', roughness: 0.6 });
      const box = new THREE.Group(); box.position.set(0, 0.2, 0.31); spine.add(box); mesh(new RoundedBoxGeometry(0.4, 0.28, 0.3, 2, 0.015), cardM, box); const tp = mesh(new THREE.BoxGeometry(0.41, 0.005, 0.06), tapeM, box); tp.position.y = 0.141; box.visible = false;
      const mop = new THREE.Group(); mop.position.set(-0.05, 0, 0.3); mop.rotation.z = 0.12; spine.add(mop); mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.45, 10), std({ color: '#c8a24a', roughness: 0.5 }), mop).position.y = -0.15;
      const mh = mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.14, 14), std({ color: '#e8e2d0', roughness: 1 }), mop); mh.position.y = -0.85; mop.visible = false;
      const tray = new THREE.Group(); tray.position.set(0, 0.12, 0.3); spine.add(tray); mesh(new RoundedBoxGeometry(0.46, 0.025, 0.32, 2, 0.01), std({ color: '#d8dde4', roughness: 0.5 }), tray);
      const pl = mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.025, 20), std({ color: '#f4f1ea', roughness: 0.4 }), tray); pl.position.set(-0.08, 0.025, 0); const fd = mesh(new THREE.SphereGeometry(0.06, 14, 10), std({ color: '#e8a640', roughness: 0.7 }), tray); fd.position.set(-0.08, 0.05, 0); fd.scale.y = 0.5;
      const cup = mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.1, 14), std({ color: '#d23a30', roughness: 0.5 }), tray); cup.position.set(0.13, 0.06, 0.05); const ap = mesh(new THREE.SphereGeometry(0.035, 12, 10), std({ color: '#5aa83a', roughness: 0.5 }), tray); ap.position.set(0.12, 0.045, -0.08); tray.visible = false;
      const ball = new THREE.Group(); ball.position.set(0, 0.25, 0.3); spine.add(ball); { const bc = document.createElement('canvas'); bc.width = 256; bc.height = 128; const bg = bc.getContext('2d'); bg.fillStyle = '#e0702a'; bg.fillRect(0, 0, 256, 128); bg.strokeStyle = '#2a1a10'; bg.lineWidth = 5; for (const x of [64, 128, 192]) { bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, 128); bg.stroke(); } bg.beginPath(); bg.moveTo(0, 64); bg.lineTo(256, 64); bg.stroke(); const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; mesh(new THREE.SphereGeometry(0.12, 24, 16), std({ map: bt, roughness: 0.7 }), ball); } ball.visible = false;
      props.box2 = box; props.mop2 = mop; props.tray2 = tray; props.ball2 = ball;
      const grp = (build) => { const g = new THREE.Group(); g.position.set(0, -FORE - 0.06, 0.06); el.add(g); build(g); g.visible = false; return g; };
      props.coffee = grp((g) => { mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.13, 20), std({ color: '#f4f1ea', roughness: 0.5 }), g); const sl = mesh(new THREE.CylinderGeometry(0.047, 0.041, 0.055, 20), std({ color: '#a8743e', roughness: 0.8 }), g); sl.position.y = -0.005;
        const lid = mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 20), std({ color: '#ffffff', roughness: 0.4 }), g); lid.position.y = 0.072; g.rotation.x = Math.PI / 2; g.position.z = 0.08; });
      props.pitcher = grp((g) => { const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 20), new THREE.MeshPhysicalMaterial({ color: '#dff2ff', roughness: 0.05, transmission: 0, transparent: true, opacity: 0.55 })); gl.userData.noOutline = true; gl.userData.noAO = true; g.add(gl);
        const wt = mesh(new THREE.CylinderGeometry(0.055, 0.064, 0.13, 20), std({ color: '#8cc8f0', roughness: 0.1 }), g); wt.position.y = -0.03; const hd = mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 16, Math.PI), std({ color: '#dff2ff' }), g); hd.position.x = -0.07; hd.rotation.z = Math.PI / 2; g.rotation.x = Math.PI / 2; g.position.z = 0.1; });
      props.ring = grp((g) => { mesh(new THREE.BoxGeometry(0.07, 0.05, 0.07), std({ color: '#b0182c', roughness: 0.6 }), g); const r = mesh(new THREE.TorusGeometry(0.016, 0.005, 8, 20), std({ color: '#f2c94c', metalness: 1, roughness: 0.2 }), g); r.position.y = 0.035; const gem = mesh(new THREE.OctahedronGeometry(0.01), std({ color: '#e8f6ff', metalness: 0.2, roughness: 0.05, emissive: '#bfe6ff', emissiveIntensity: 0.6 }), g); gem.position.y = 0.055; g.rotation.x = Math.PI / 2; });
      props.papers = grp((g) => { for (let k = 0; k < 4; k++) { const pp = mesh(new THREE.BoxGeometry(0.2, 0.004, 0.28), std({ color: '#fbfaf5', roughness: 0.9 }), g); pp.position.y = k * 0.006; pp.rotation.y = (k - 1.5) * 0.12; } g.rotation.x = Math.PI / 2; g.position.z = 0.1; });
    }
    return { sh, el, hand, phone, props, slv }; };
  const L = arm(1), Rr = arm(-1);
  // legs (hip pivots)
  const leg = (s) => { const hp = new THREE.Group(); hp.position.set(s * 0.075, -0.08, 0); hips.add(hp);
    const thick = P.pantsStyle === 'jeans' ? 0.05 : LIMB; const th = limb(THIGH, P.pantsStyle === 'jeans' ? thick : LIMB, P.pantsStyle === 'jeans' ? pantsM : skinM); th.castShadow = true; hp.add(th);
    if (P.pantsStyle === 'shorts') { const sh = mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.2, 16), pantsM, hp); sh.position.y = -0.06; }
    const kn = new THREE.Group(); kn.position.y = -THIGH; hp.add(kn); const sn = limb(SHIN, P.pantsStyle === 'jeans' ? thick : LIMB, P.pantsStyle === 'jeans' ? pantsM : skinM); sn.castShadow = true; kn.add(sn);
    if (P.socks) { const so = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 12), std({ color: P.socks }), kn); so.position.y = -SHIN + 0.04; }
    const ft = new THREE.Group(); ft.position.y = -SHIN - 0.02; kn.add(ft);
    const shoe = mesh(new THREE.CapsuleGeometry(0.062, 0.12, 6, 16).rotateX(Math.PI / 2).scale(1, 0.78, 1), shoeM, ft); shoe.position.set(0, -0.02, 0.05);
    const sole = mesh(new THREE.CapsuleGeometry(0.064, 0.12, 6, 16).rotateX(Math.PI / 2).scale(1, 0.25, 1), soleM, ft); sole.position.set(0, -0.055, 0.05); return { hp, kn, ft }; };
  const LL = leg(1), RL = leg(-1);
  if (P.outline !== false) addOutline(root); root.scale.setScalar(P.scale);
  root.traverse((m) => { if (m.isMesh) m.userData.char = true; });

  // ---------- face API ----------
  let fkey = ''; var face = (expr = 'neutral', fo = {}) => { const k = expr + JSON.stringify(fo); if (k === fkey) return api; fkey = k; drawFace(fg, expr, fo); faceT.needsUpdate = true; return api; };


  // ---------- arm IK: put the hand centre on a target (spine-local coords) ----------
  const HB = FORE + 0.04, ikCache = new Map();
  const fk = (s, fw, out, elb) => { // hand pos relative to shoulder, rotation order XZY with twist 0
    const cz = Math.cos(s * out), sz = Math.sin(s * out), cx = Math.cos(-fw), sx = Math.sin(-fw), ce = Math.cos(-elb), se = Math.sin(-elb);
    const lx = 0, ly = -UP_ARM - HB * ce, lz = -HB * se;                         // in shoulder frame before Rz,Rx
    const x1 = lx * cz - ly * sz, y1 = lx * sz + ly * cz, z1 = lz;              // Rz
    return [x1, y1 * cx - z1 * sx, y1 * sx + z1 * cx]; };                        // Rx
  const solve = (s, tx, ty, tz) => { const key = s + ':' + tx.toFixed(3) + ',' + ty.toFixed(3) + ',' + tz.toFixed(3); const hit = ikCache.get(key); if (hit) return hit;
    const ox = s * 0.19, oy = 0.43, rx = tx - ox, ry = ty - oy, rz = tz; let best = [0, 0.1, 0.2], bd = 1e9;
    const err = (a) => { const h = fk(s, a[0], a[1], a[2]); return (h[0] - rx) ** 2 + (h[1] - ry) ** 2 + (h[2] - rz) ** 2 + 0.006 * (a[1] - 0.8) ** 2; };
    for (let fw = -0.4; fw <= 2.6; fw += 0.2) for (let out = -0.6; out <= 1.4; out += 0.2) for (let elb = 0; elb <= 2.6; elb += 0.2) { const e = err([fw, out, elb]); if (e < bd) { bd = e; best = [fw, out, elb]; } }
    let st = 0.1; for (let it = 0; it < 40; it++) { let moved = false; for (let k = 0; k < 3; k++) for (const d of [st, -st]) { const c = best.slice(); c[k] += d; if (k === 2) c[2] = Math.max(0, Math.min(2.7, c[2])); const e = err(c); if (e < bd) { bd = e; best = c; moved = true; } } if (!moved) st *= 0.5; if (st < 0.002) break; }
    ikCache.set(key, best); return best; };


  // two-bone arm IK with an elbow pole (elbows out, down, slightly back) -> whole arm visible from the front
  const _v = (x, y, z) => new THREE.Vector3(x, y, z), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _I = new THREE.Quaternion();
  const armIK = (A, s, t, pole = [1, -0.7, -0.45]) => { const S = _v(s * 0.19, 0.43, 0), T = _v(...t), a = UP_ARM, b = HB;
    const D = T.clone().sub(S); let d = D.length(); d = Math.min(Math.max(d, Math.abs(a - b) + 0.01), a + b - 0.002); const ax = D.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    const P = _v(s * pole[0], pole[1], pole[2]); P.sub(ax.clone().multiplyScalar(P.dot(ax))).normalize();
    const E = S.clone().add(ax.clone().multiplyScalar(x)).add(P.multiplyScalar(h));
    const Y = S.clone().sub(E).normalize(); const F = T.clone().sub(E).normalize();     // -Y points to elbow
    let Z = F.clone().sub(Y.clone().multiplyScalar(F.dot(Y))); if (Z.lengthSq() < 1e-6) Z = _v(0, 0, 1); Z.normalize(); const X = Y.clone().cross(Z).normalize();
    _m.makeBasis(X, Y, Z); A.sh.quaternion.setFromRotationMatrix(_m); const elb = Math.acos(THREE.MathUtils.clamp(-Y.dot(F), -1, 1)); A.el.rotation.set(-elb, 0, 0);
    if (A.slv) { _q.copy(A.sh.quaternion); A.slv.quaternion.copy(_I).slerp(_q, 0.8); } };

  // ---------- pose API ----------
  // arm: [forward(x), out(z), elbow, twist]; leg: [forward, out, knee]
  const setArm = (A, s, [fw = 0, out = 0.12, elb = 0.15, tw = 0]) => { A.sh.rotation.set(-fw, tw * s, s * out, 'XZY'); A.el.rotation.set(-elb, 0, 0); if (A.slv) { const lag = (a, k) => Math.sign(a) * Math.max(0, Math.abs(a) - Math.min(Math.abs(a) * 0.5, k)); A.slv.rotation.set(-lag(fw, 0.45), tw * s, s * lag(out, 0.4), 'XZY'); } };
  const setLeg = (G, s, [fw = 0, out = 0.02, knee = 0]) => { G.hp.rotation.set(-fw, 0, s * out); G.kn.rotation.set(knee, 0, 0); G.ft.rotation.set(fw - knee, 0, 0); };
  let api; const pose = (name = 'stand', p = {}) => {
    const t = p.t || 0; let l = [0, 0.14, 0.2], r = [0, 0.14, 0.2], ll = [0, 0.03, 0], rl = [0, 0.03, 0], bob = 0, lean = 0, tilt = 0, sideK = 0.12, yaw = p.yaw || 0, seat = 0;
    const breathe = Math.sin(t * 2.2) * 0.012;
    switch (name) {
      case 'wave': r = [0.2, 2.5 + Math.sin(t * 9) * 0.25, 0.5]; tilt = 0.08; break;
      case 'armsUp': l = [0.15, 2.7, 0.25]; r = [0.15, 2.7, 0.25]; bob = Math.abs(Math.sin(t * 6)) * 0.04; break;
      case 'shrug': l = [0.3, 0.6, 1.6, -0.9]; r = [0.3, 0.6, 1.6, -0.9]; tilt = 0.12; break;
      case 'point': r = [1.45, 0.25, 0.05]; break;
      case 'phone': r = [0.55, 0.15, 1.95, -0.35]; tilt = -0.32; break;
      case 'think': r = [0.35, 0.25, 2.35, -0.5]; l = [0.3, 0.2, 1.4, -0.7]; tilt = 0.14; break;
      case 'handsHead': l = [0.4, 2.0, 2.3]; r = [0.4, 2.0, 2.3]; break;
      case 'walk': case 'run': { const run = name === 'run', ph = p.phase || 0, a = Math.sin(ph * Math.PI * 2), k = run ? 1.5 : 0.9, sw = run ? 0.75 : 0.42;
        ll = [a * sw, 0.03, Math.max(0, -Math.cos(ph * Math.PI * 2)) * k * 0.7 + 0.08]; rl = [-a * sw, 0.03, Math.max(0, Math.cos(ph * Math.PI * 2)) * k * 0.7 + 0.08];
        l = [-a * sw * 0.9, 0.12, run ? 1.4 : 0.35]; r = [a * sw * 0.9, 0.12, run ? 1.4 : 0.35]; bob = Math.abs(Math.cos(ph * Math.PI * 2)) * (run ? 0.07 : 0.035) - 0.02; lean = run ? 0.22 : 0.06; tilt = a * 0.04; break; }
      case 'clap': { const c = Math.abs(Math.sin(t * 14)); l = [1.0, -0.1 - c * 0.25, 1.15]; r = [1.0, -0.1 - c * 0.25, 1.15]; bob = c * 0.01; break; }
      case 'fall': l = [2.4, 0.5, 0.25]; r = [2.2, 0.7, 0.35]; ll = [0.5, 0.05, 0.4]; rl = [-0.7, 0.05, 0.9]; lean = 0.3; tilt = -0.2; break;
      case 'flat': l = [2.8, 0.45, 0.1]; r = [2.8, 0.45, 0.1]; ll = [0.05, 0.12, 0.2]; rl = [0.05, 0.12, 0.6]; break;
      case 'pour': r = [1.15, 0.12, 0.55]; tilt = -0.1; break;
      case 'pocket': r = [-0.2, 0.32, 0.9, 0.4]; l = [0.05, 0.12, 0.25]; break;
      case 'crossed': l = [0.6, -0.55, 2.0, 0.2]; r = [0.6, -0.55, 2.0, 0.2]; break;
      case 'handsFace': { const j = (p.jitter || 0) * Math.sin(t * 40) * 0.08; l = [1.1 + j, 0.05, 1.9]; r = [1.1 - j, 0.05, 1.9]; break; }
      case 'hold': r = [0.9, 0.12, 1.0]; break;
      case 'hug': l = [1.3, -0.35, 0.9]; r = [1.3, -0.35, 0.9]; break;
      case 'cradle': l = [0.75, -0.5, 1.75]; r = [0.85, -0.35, 1.55]; break;
      case 'walkCradle': case 'walkHold': case 'walkCarry': { const ph = p.phase || 0, a = Math.sin(ph * Math.PI * 2);
        ll = [a * 0.36, 0.03, Math.max(0, -Math.cos(ph * Math.PI * 2)) * 0.55 + 0.08]; rl = [-a * 0.36, 0.03, Math.max(0, Math.cos(ph * Math.PI * 2)) * 0.55 + 0.08]; bob = Math.abs(Math.cos(ph * Math.PI * 2)) * 0.03 - 0.02; lean = 0.05;
        if (name === 'walkCradle') { l = [0.75, -0.5, 1.75]; r = [0.85, -0.35, 1.55]; } else if (name === 'walkHold') { l = [-a * 0.3, 0.12, 0.35]; r = [0.9, 0.12, 1.0]; } else { l = [1.2, 0.5, 1.5]; r = [1.2, 0.5, 1.5]; lean = 0.18; } break; }
      case 'sitCradle': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.75, -0.5, 1.75]; r = [0.85, -0.35, 1.55]; seat = 1; break;
      case 'reachUp': l = [2.4, 0.2, 0.3]; r = [0.2, 0.12, 0.2]; break;
      case 'lie': l = [0.1, 0.18, 0.1]; r = [0.1, 0.18, 0.1]; break;
      case 'sitTable': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.95, 0.08, 1.0]; r = [0.95, 0.08, 1.0]; seat = 1; break;
      case 'sitHold': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.95, 0.08, 1.0]; r = [0.9, 0.12, 1.15]; seat = 1; break;
      case 'sitCheer': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.3, 2.5 + Math.sin(t * 8) * 0.2, 0.3]; r = [0.3, 2.5 + Math.cos(t * 8) * 0.2, 0.3]; seat = 1; break;
      case 'sitShake': { const j = (p.jitter ?? 1) * Math.sin(t * 45) * 0.06; ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [1.15 + j, -0.05, 1.7]; r = [1.15 - j, -0.05, 1.7]; seat = 1; break; }
      case 'sitPocket': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.95, 0.08, 1.0]; r = [-0.1, 0.3, 1.1, 0.4]; seat = 1; break;
      case 'sitLaugh': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.6, 0.15, 1.6]; r = [0.95, 0.08, 1.0]; bob = Math.abs(Math.sin(t * 10)) * 0.015; tilt = -0.15; seat = 1; break;
      case 'sitSad': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.8, 0.05, 1.3]; r = [0.8, 0.05, 1.3]; tilt = 0.3; lean = 0.12; seat = 1; break;
      case 'type': { const k = Math.sin(t * 22) * 0.05; ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [1.0 + k, 0.1, 1.05]; r = [1.0 - k, 0.1, 1.05]; seat = 1; break; }
      case 'floorSit': ll = [1.5, 0.1, 0.12]; rl = [1.5, 0.1, 0.12]; l = [0.55, 0.15, 0.35]; r = [0.55, 0.15, 0.35]; lean = -0.1; seat = 1; break;
      case 'floorKnees': ll = [2.25, 0.12, 2.35]; rl = [2.25, 0.12, 2.35]; l = [1.05, -0.15, 0.7]; r = [1.05, -0.15, 0.7]; tilt = 0.25; seat = 1; break;
      case 'kneelHug': ll = [2.25, 0.12, 2.35]; rl = [2.25, 0.12, 2.35]; l = [1.3, -0.35, 0.9]; r = [1.3, -0.35, 0.9]; seat = 1; break;
      case 'floorHold': ll = [1.5, 0.1, 0.12]; rl = [1.5, 0.1, 0.12]; l = [0.95, 0.12, 1.0]; r = [0.9, 0.12, 1.0]; lean = -0.05; seat = 1; break;
      case 'sit': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.35, 0.12, 0.9]; r = [0.35, 0.12, 0.9]; seat = 1; break;
      case 'sitPhone': ll = [1.5, 0.06, 1.5]; rl = [1.5, 0.06, 1.5]; l = [0.6, 0.1, 1.7, 0.3]; r = [0.6, 0.1, 1.7, -0.3]; tilt = -0.32; seat = 1; break;
    }
    if (p.l) l = p.l; if (p.r) r = p.r; if (p.ll) ll = p.ll; if (p.rl) rl = p.rl;
    // hands that must touch something are solved with IK (spine-local targets; +x = character's left)
    const T_ = {}; const jit = Math.sin(t * 22) * 0.012;
    const THIGH_L = [0.1, 0.02, 0.2], TABLE = [0.15, 0.27, 0.3];
    const holdPhone = Rr.phone && (p.phone ?? (name === 'phone' || name === 'sitPhone'));
    if (holdPhone) { T_.l = [0.085, 0.2, 0.24]; T_.r = [-0.085, 0.2, 0.24]; }
    if (Rr.props.box2) { Rr.props.box2.visible = p.hold2 === 'box'; Rr.props.mop2.visible = p.hold2 === 'mop'; Rr.props.tray2.visible = p.hold2 === 'tray'; Rr.props.ball2.visible = p.hold2 === 'ball'; }
    if (p.hold2 === 'tray') { T_.l = [0.21, 0.12, 0.3]; T_.r = [-0.21, 0.12, 0.3]; }
    if (p.hold2 === 'ball') { T_.l = [0.11, 0.25, 0.3]; T_.r = [-0.11, 0.25, 0.3]; }
    if (p.hold2 === 'box') { T_.l = [0.2, 0.19, 0.3]; T_.r = [-0.2, 0.19, 0.3]; }
    if (p.hold2 === 'mop') { const w = Math.sin(t * 3) * 0.04; Rr.props.mop2.rotation.x = w; T_.l = [-0.02, 0.3, 0.3 + w * 0.3]; T_.r = [-0.08, -0.05, 0.31 - w * 0.4]; }
    switch (name) {
      case 'sit': if (!p.l) T_.l = THIGH_L; if (!p.r) T_.r = [-THIGH_L[0], THIGH_L[1], THIGH_L[2]]; break;
      case 'sitSad': T_.l = [0.05, 0.02, 0.28]; T_.r = [-0.05, 0.02, 0.28]; break;
      case 'sitTable': if (!p.l) T_.l = TABLE; if (!p.r) T_.r = [-TABLE[0], TABLE[1], TABLE[2]]; break;
      case 'type': T_.l = [0.12, 0.2 + jit, 0.3]; T_.r = [-0.12, 0.2 - jit, 0.3]; break;
      case 'sitHold': T_.l = TABLE; break;
      case 'sitPocket': T_.l = TABLE; break;
      case 'sitLaugh': T_.r = [-TABLE[0], TABLE[1], TABLE[2]]; break;
    }
    if (p.tl) T_.l = p.tl; if (p.tr) T_.r = p.tr;
 Rr.phone.visible = window.NOPHONE ? false : (p.phone ?? (name === 'phone' || name === 'sitPhone')); for (const k in Rr.props) if (!k.endsWith('2')) Rr.props[k].visible = p.hold === k;
    setArm(L, 1, l); setArm(Rr, -1, r); if (T_.l) armIK(L, 1, T_.l, holdPhone ? [1, -0.45, -0.55] : undefined); if (T_.r) armIK(Rr, -1, T_.r, holdPhone ? [1, -0.45, -0.55] : undefined); setLeg(LL, 1, ll); setLeg(RL, -1, rl);
    // seated: hips drop by thigh length so the pelvis rests on the seat at root y
    body.position.y = seat ? -(THIGH * 0.0) + 0 : bob; hips.position.y = seat ? 0.481 : WAIST;
    if (seat) { body.position.z = -0.02; }
    spine.rotation.set(lean + (p.lean || 0), 0, 0); spine.position.y = breathe; head.rotation.set(tilt * 0.5 + (p.nod || 0), yaw, tilt * (p.tiltSide ?? sideK));
    return api; };
  api = { root, head, face, pose, hand: Rr.hand, handL: L.hand, seatHeight: 0.346 };
  face('neutral'); pose('stand'); return api;
}

// palette helpers for crowds / variety
export const SKINS = ['#efc2a0', '#e8b892', '#c98d62', '#a86b45', '#7a4a2e', '#5a3420', '#f0c9a8'];
export const HAIRS = ['short', 'pomp', 'messy', 'longPart', 'pony', 'lowPony', 'pigtails', 'curlsLong', 'curly', 'afro', 'spiky', 'long', 'bob', 'bun', 'ponytail', 'locs', 'buzz'];
export const HAIRCOLS = ['#1d1410', '#2a1c14', '#4a2e1c', '#6b4228', '#a8742e', '#c9962e', '#d6a83c', '#ddb04a', '#8a8a8a', '#b0402a'];
export const SHIRTS = ['#d23a30', '#2f6fd0', '#2f9a52', '#f2b233', '#7a4ad0', '#f07a2a', '#2a2d33', '#e8e6e0', '#d84a8a', '#3ab0b8'];
