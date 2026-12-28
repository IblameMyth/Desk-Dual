/* 3D renderer (three.js). Physics stays 2D: world x/y maps to scene x/z, desk top is y = 0. */
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { DeskRenderer } from './render.js';
import { settings } from './settings.js';

const FLOOR = -240;
const SKIN = { blue: '#1671c8', red: '#d63f38', p1: '#1671c8', p2: '#d63f38' };
const GOLD = '#d8ad4e', STEEL = '#d5dbe2';
function rand(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

function tex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

function woodTex(seed, base) {
  return tex(1024, 1024, (g, w, h) => {
    const r = rand(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const y = r() * h, amp = 2 + r() * 9, p = r() * 6;
      g.strokeStyle = r() > .3 ? `rgba(70,30,8,${.05 + r() * .16})` : `rgba(255,214,160,${.04 + r() * .1})`;
      g.lineWidth = .6 + r() * 3; g.beginPath();
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * .007 + p) * amp);
      g.stroke();
    }
    for (let i = 0; i < 60; i++) { // scratches
      const x = r() * w, y = r() * h;
      g.strokeStyle = 'rgba(255,230,190,.16)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 70 - 20, y - r() * 60); g.stroke();
    }
    g.fillStyle = 'rgba(60,30,10,.3)'; g.font = 'bold 34px sans-serif';
    g.fillText('9-A', 90, 260); g.fillText('MATHS', 760, 640);
  });
}

const floorTex = () => tex(1024, 1024, (g, w) => {
  const r = rand(77);
  g.fillStyle = '#9c9384'; g.fillRect(0, 0, w, w);
  const chips = ['#5d574d', '#cfc6b4', '#7b4f3c', '#e6dfd0', '#6c7466'];
  for (let i = 0; i < 14000; i++) {
    g.fillStyle = chips[i % 5]; g.beginPath();
    g.ellipse(r() * w, r() * w, 1 + r() * 5, 1 + r() * 3, r() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = '#4f4a40'; g.lineWidth = 4;
  for (let i = 0; i <= 4; i++) { g.strokeRect(i * 256, -4, 0.1, w + 8); g.strokeRect(-4, i * 256, w + 8, 0.1); }
}, [6, 6]);

// soft contact shadow (ambient occlusion) or light patch
const soft = (w, d, color, opacity, blend) => {
  const map = tex(128, 128, (g) => { g.shadowColor = '#fff'; g.shadowBlur = 22; g.shadowOffsetX = 200; g.fillStyle = '#fff'; g.fillRect(-172, 28, 72, 72); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, d * 1.6), new THREE.MeshBasicMaterial({ color, map, opacity, transparent: true, depthWrite: false, blending: blend || THREE.NormalBlending }));
  m.rotation.x = -Math.PI / 2; return m;
};

const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({
  color, roughness: .22, clearcoat: 1, clearcoatRoughness: .08, transparent: true, ...o,
});
// capEnd is a fraction of the length. Colours follow each pen photo.
const SPEC = {
  pen1: { capEnd: .22, cap: '#173a8c', clip: '#173a8c', trim: '#1a3f9a', end: '#173a8c' },
  pen2: { capEnd: .26, cap: '#121318', clip: '#1c2fd0', sides: 8, trim: '#121318', end: '#1c2fd0' },
  pen3: { capEnd: .42, cap: '#1c3fc0', photoCap: true, point: true, trim: '#1c3fc0', end: '#dfe6f2', clip: '#1c3fc0' },
  pen4: { capEnd: .39, cap: '#35343b', clip: '#d5dbe2', metalClip: true, trim: '#35343b', end: '#232228' },
  pen5: { capEnd: .37, drop: 30, cap: '#17130d', clip: '#d5dbe2', metalClip: true, trim: '#17130d', end: '#17130d' },
  pen6: { capEnd: .39, cap: '#66655a', clip: '#d5dbe2', metalClip: true, button: '#13823c', trim: '#66655a', end: '#55544a' },
  pen7: { capEnd: .39, cap: '#161638', clip: '#dfe4ea', metalClip: true, trim: '#161638', end: '#161638' },
  pen8: { capEnd: .39, cap: '#dce8f0', glass: true, clip: '#1173bd', trim: '#dce8f0', end: '#1173bd' },
  pen9: { capEnd: .4, cap: '#0d0d17', clip: '#d8ad4e', metalClip: true, ring: '#d8ad4e' },
  pen10: { capEnd: .45, cap: '#d9dde2', clip: '#d8ad4e', metalClip: true, ring: '#d8ad4e', metalCap: true, nib: true },
  starter: { pencil: true, body: '#a51a15' },
};

// Straighten the photo (several were shot at a slant), then unroll the pen column by column.
function photoStrip(img) {
  const tall = img.height > img.width;
  const c = document.createElement('canvas'); c.width = tall ? img.height : img.width; c.height = tall ? img.width : img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  const paint = (angle) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2); g.rotate(angle); if (tall) g.rotate(-Math.PI / 2);
    g.drawImage(img, -img.width / 2, -img.height / 2);
    return g.getImageData(0, 0, c.width, c.height).data;
  };
  let d = paint(0), n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 120) {
    n++; sx += x; sy += y; sxx += x * x; sxy += x * y; syy += y * y;
  }
  d = paint(-.5 * Math.atan2(2 * (sxy - sx * sy / n), (sxx - sx * sx / n) - (syy - sy * sy / n)));
  const cols = [];
  for (let x = 0; x < c.width; x++) {
    let lo = -1, hi = -1;
    for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4 + 3] > 120) { if (lo < 0) lo = y; hi = y; }
    if (lo >= 0) cols.push([x, lo, hi]);
  }
  const out = document.createElement('canvas'); out.width = 1536; out.height = 192;
  const o = out.getContext('2d');
  for (let i = 0; i < out.width; i++) {
    const [x, lo, hi] = cols[Math.floor(i / out.width * cols.length)];
    const trim = (hi - lo) * .06;
    o.drawImage(c, x, lo + trim, 1, Math.max(1, hi - lo - 2 * trim), i, 0, 1, out.height);
  }
  // unsharp mask: several photos are soft
  const px = o.getImageData(0, 0, out.width, out.height), src = px.data.slice(), row = out.width * 4;
  for (let i = row; i < src.length - row; i++) if (i % 4 !== 3) {
    px.data[i] = src[i] + .7 * (4 * src[i] - src[i - 4] - src[i + 4] - src[i - row] - src[i + row]) / 2;
  }
  o.putImageData(px, 0, 0);
  return out;
}

// Lift only the printing off the photo, so it sits sharp on a clean, evenly coloured body.
function keyPrint(c, body, clear) {
  const g = c.getContext('2d'), px = g.getImageData(0, 0, c.width, c.height), d = px.data;
  const rgb = [1, 3, 5].map((i) => parseInt(body.slice(i, i + 2), 16));
  // the photo's own body colour: the median of its pixels
  const own = [0, 1, 2].map((ch) => { const v = []; for (let i = ch; i < d.length; i += 64) v.push(d[i]); return v.sort((a, b) => a - b)[v.length >> 1]; });
  for (let i = 0; i < d.length; i += 4) {
    const y = (i / 4 / c.width | 0) / c.height;
    const dist = Math.hypot(d[i] - own[0], d[i + 1] - own[1], d[i + 2] - own[2]);
    let k = Math.min(1, Math.max(0, (dist - 32) / 45));
    if (y < .2 || y > .8) k = 0; // edge glare in the photo is not printing
    for (let ch = 0; ch < 3; ch++) d[i + ch] = rgb[ch] + (Math.min(255, d[i + ch] * 1.12) - rgb[ch]) * k;
    if (clear) d[i + 3] = 40 + 215 * k;
  }
  g.putImageData(px, 0, 0);
}

// Sharp studio/classroom reflections: ceiling tube lights and windows give crisp highlight lines.
let studio;
function studioEnv() {
  if (studio) return studio;
  studio = tex(1024, 512, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    [[0, '#8d8a84'], [.45, '#cbbd9c'], [.55, '#6b543a'], [1, '#2a1d12']].forEach(([p, c]) => bg.addColorStop(p, c));
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.filter = 'blur(3px)'; g.fillStyle = '#fff';
    g.fillRect(0, 62, w, 22); g.fillRect(0, 18, w, 12); g.fillRect(0, 128, w, 7);
    for (const x of [90, 390, 720]) { g.fillStyle = '#eaf4ff'; g.fillRect(x, 150, 110, 105); g.fillStyle = '#5a4630'; g.fillRect(x + 52, 150, 6, 105); }
  });
  studio.mapping = THREE.EquirectangularReflectionMapping;
  return studio;
}

// Every pen is built part by part, as an original design with no brand artwork.
const LOOK = {
  pen1:  { body: '#eaf6ff', cap: '#1647b8', clear: true, sides: 6, text: 'BALL 0.7' },
  pen2:  { body: '#17181d', cap: '#0c0d10', end: '#1b39d6', matte: true, text: '0.6 GEL' },
  pen3:  { body: '#c8d0dc', cap: '#1c3fc0', end: '#e8edf5', metal: .7, bands: '#1c3fc0', text: 'INK METER' },
  pen4:  { body: '#3a3942', cap: '#2b2a31', window: '#1b2a6b', text: 'LIQUID INK 0.5' },
  pen5:  { body: '#1d211c', cap: '#141713', window: '#0d0f0c', text: 'LIQUID INK 0.7' },
  pen6:  { body: '#8a897c', cap: '#77766a', end: '#13823c', metal: .8, text: 'ROLLER FINE' },
  pen7:  { body: '#191a44', cap: '#191a44', art: ['#3f7fd0', '#d63f38', '#e8edf5'], text: 'GEL 0.5' },
  pen8:  { body: '#d8ecf8', cap: '#b9d9ee', clear: true, end: '#1173bd', nib: true, text: 'FOUNTAIN' },
  pen9:  { body: '#0d0d17', cap: '#0d0d17', trim: '#d8ad4e', art: ['#d8ad4e', '#7a5c22'], text: 'GOLD EDITION' },
  pen10: { body: '#0b0b0e', cap: '#cfd4da', trim: '#d8ad4e', metalCap: true, nib: true, text: 'CLASSIC' },
};
function modelledPen(L, id) {
  const k = LOOK[id], R = 10.2, group = new THREE.Group(), env = studioEnv();
  const mat = (color, o = {}) => phys(color, { roughness: .16, envMap: env, envMapIntensity: 1.15, ...o });
  const metal = (c, o) => mat(c, { metalness: 1, roughness: .12, ...o });
  const add = (geo, m, x = 0, y = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0); o.castShadow = true; group.add(o); return o; };
  const turn = (pts, m, sides = 72) => {
    const o = add(new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r * R, x * L)), sides), m);
    o.rotation.z = -Math.PI / 2; return o;
  };
  const ring = (x, r, m, t = .55) => { const o = add(new THREE.TorusGeometry(r * R, t, 12, 64), m, x * L); o.rotation.y = Math.PI / 2; };
  const trim = metal(k.trim || '#dfe4ea');
  const body = k.clear ? mat(k.body, { opacity: .3, roughness: .02, depthWrite: false })
    : mat(k.body, { metalness: k.metal || 0, roughness: k.matte ? .48 : .14, clearcoat: k.matte ? .2 : 1 });
  const cap = k.metalCap ? metal(k.cap, { roughness: .2 }) : mat(k.cap);
  if (k.clear) { // refill and ink visible through the barrel
    turn([[-.4, .3], [.4, .3]], mat('#f2f4f7', { opacity: .6 }), 32);
    turn([[-.12, .42], [.36, .42]], mat('#10277f'), 32);
  }
  turn([[-.13, .96], [.3, .97], [.34, .95]], body, k.sides || 72);
  // grip section, cone and tip
  turn([[.34, .95], [.355, 1], [.42, .84]], mat(k.clear || k.metal ? k.cap : k.body, { roughness: .5 }));
  for (let i = 0; i < 6; i++) ring(.358 + i * .01, .99 - i * .022, mat('#22242a', { roughness: .6 }), .45);
  if (k.nib) {
    turn([[.42, .7], [.432, .62], [.44, .5]], trim);
    const n = add(new THREE.ConeGeometry(R * .5, L * .065, 48), trim, L * .472); n.rotation.z = -Math.PI / 2; n.scale.z = .55;
    add(new THREE.BoxGeometry(L * .04, .3, .5), mat('#111111'), L * .475, R * .2);
    add(new THREE.SphereGeometry(.9, 16, 12), metal('#eef1f4'), L * .504);
  } else {
    turn([[.42, .82], [.47, .3], [.474, .26]], metal(k.trim || '#d9b45c'));
    turn([[.474, .2], [.49, .12], [.497, .05], [.5, 0]], metal('#e8ecf1'));
  }
  // cap with a rounded end, lip and finial
  turn([[-.475, 0], [-.473, .65], [-.464, .9], [-.448, 1.06], [-.15, 1.09], [-.142, 1.02], [-.13, .96]], cap, k.sides || 72);
  ring(-.15, 1.07, trim, .9); ring(-.17, 1.08, trim, .35); ring(-.445, 1.06, trim, .45);
  turn([[-.5, 0], [-.497, .35], [-.488, .55], [-.473, .68]], mat(k.end || k.cap));
  if (k.window) { ring(.08, .97, trim); ring(.27, .97, trim); }
  if (k.bands) { ring(.02, .98, mat(k.bands), 1.6); turn([[.24, .99], [.3, .99]], mat(k.bands)); }
  // printing (and artwork) wrapped over the upward face
  const map = tex(2048, 256, (g) => {
    if (k.art) for (let i = 0; i < 70; i++) {
      const x = (i < 45 ? 0 : 1700) + (i * 97) % 340, y = (i * 61) % 256, z = 22 + (i * 13) % 30;
      g.fillStyle = k.art[i % k.art.length]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + z, y + z / 3); g.lineTo(x + z / 4, y + z); g.fill();
    }
    g.fillStyle = k.clear ? '#14285c' : k.metal ? '#15181f' : k.trim || '#e9edf3';
    g.font = 'italic 800 76px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k.text, 1100, 128);
  });
  const arc = new THREE.CylinderGeometry(R + .14, R + .14, .42 * L, 48, 1, true, Math.PI * 1.5 - 1.1, 2.2);
  const uv = arc.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, 1 - u); }
  const p = add(arc, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), .08 * L);
  p.rotation.z = -Math.PI / 2; p.castShadow = false;
  // sprung clip
  const x0 = -.462 * L, x1 = -.18 * L, y = R * 1.07;
  const sh = new THREE.Shape();
  sh.moveTo(x0, y - 1); sh.lineTo(x0, y + 4); sh.quadraticCurveTo((x0 + x1) / 2, y + 5.6, x1, y + 2.6);
  sh.quadraticCurveTo(x1 + 3, y + .4, x1 - 2, y + .3); sh.quadraticCurveTo((x0 + x1) / 2, y + 3.4, x0 + 6, y + 2); sh.lineTo(x0 + 6, y - 1);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 3.2, bevelThickness: 1, bevelSize: .7, bevelSegments: 4, curveSegments: 32 });
  geo.translate(0, 0, -1.6);
  add(geo, k.matte || k.clear ? cap : trim);
  return group;
}

function buildPen(img, L, modelId) {
  if (modelId === 'pen1') return modelledPen(L, modelId);
  const k = SPEC[modelId] || SPEC.starter;
  const R = 10.2, group = new THREE.Group(), strip = photoStrip(img);
  const solid = (c, o) => phys(c, { roughness: .45, clearcoat: .55, clearcoatRoughness: .3, ...o });
  const shiny = (c) => phys(c, { metalness: 1, roughness: .2 });
  // lathe a profile of [position along pen (-.5..5), radius factor]
  const turn = (pts, mat, sides = k.sides || 48) => {
    const geo = new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r * R, x * L)), sides);
    const m = new THREE.Mesh(mat.flatShading ? geo.toNonIndexed() : geo, mat);
    if (mat.flatShading) m.geometry.computeVertexNormals();
    m.rotation.z = -Math.PI / 2; group.add(m); return m;
  };
  // project the matching stretch of the photo onto a part, as seen from above
  const photo = (from, to, pts, o) => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 256;
    const cg = c.getContext('2d', { willReadFrequently: true });
    cg.imageSmoothingQuality = 'high';
    // keep the printing on the upward face, clear of the curve at the sides
    cg.drawImage(strip, from * 1536, 0, (to - from) * 1536, 192, 0, 0, 2048, 256);
    const flat = document.createElement('canvas'); flat.width = 2048; flat.height = 256;
    flat.getContext('2d').drawImage(c, 0, 0);
    cg.drawImage(flat, 0, 0, 2048, 3, 0, 0, 2048, 256);
    cg.drawImage(flat, 0, 46 + (k.drop || 0), 2048, 164);
    if (k.body) keyPrint(c, k.body);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
    const m = turn(pts, solid('#ffffff', { map, roughness: k.matte ? .65 : .5, metalness: k.satin ? .3 : 0, clearcoat: k.matte ? .1 : .35, ...o }));
    const p = m.geometry.attributes.position, uv = m.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getY(i) / L + .5 - from) / (to - from), .5 - p.getZ(i) / (2.04 * R));
  };
  if (k.pencil) { // photo has the sharpened end on the left
    photo(.16, 1, [[-.34, 1], [.49, 1], [.5, .9], [.5, 0]], { flatShading: true, clearcoat: .6 });
    group.children[0].rotation.x = 0;
    turn([[.488, 1.04], [.497, 1.04], [.502, .5], [.503, 0]], shiny('#d8ad4e'), 6);
    turn([[.474, 1.05], [.478, 1.05]], shiny('#d8ad4e'), 6);
    turn([[.458, 1.03], [.466, 1.03]], solid('#111111'), 6);
    turn([[-.47, .22], [-.34, 1]], solid('#d8a66a', { roughness: .75, clearcoat: 0, flatShading: true }), 6);
    turn([[-.5, 0], [-.47, .22]], solid('#8e1d18', { roughness: .5 }));
    return group;
  }
  if (modelId === 'pen2') { // whole body, cap and end plug come straight from the Pentonic photo
    const a = k.capEnd - .5, soft = { roughness: .42, clearcoat: .4 };
    photo(0, k.capEnd, [[-.5, 0], [-.497, .75], [-.485, .98], [-.46, 1.06], [a - .006, 1.08], [a, .92]], soft);
    photo(k.capEnd, 1, [[a, .92], [.488, .86], [.498, .7], [.5, 0]], soft);
    return group;
  }
  const a = k.capEnd - .5, end = k.nib ? .38 : .49;
  const barrel = [[a, .9], [end - .02, .88], [end, .72], [end, 0]];
  photo(k.capEnd, end + .5, barrel);
  const capShape = k.point
    ? [[-.5, 0], [-.495, .3], [-.42, .65], [-.38, 1.05], [a, 1.02], [a, .9]]
    : [[-.5, 0], [-.497, .7], [-.485, .94], [-.46, 1.04], [a - .005, 1.08], [a, .9]];
  if (k.photoCap) photo(0, k.capEnd, capShape);
  else turn(capShape, k.metalCap ? shiny(k.cap) : solid(k.cap, k.glass ? { opacity: .7, roughness: .08 } : {}));
  turn([[a - .012, 1.05], [a - .008, 1.13], [a + .008, 1.13], [a + .012, .9]], shiny(k.ring || k.trim || '#c9d0d8'), 48);
  if (!k.nib) {
    turn([[-.512, 0], [-.51, .34], [-.5, .46], [-.494, .5]], shiny(k.button || k.clip || '#c9d0d8'));
    turn([[-.462, 1.04], [-.459, 1.085], [-.453, 1.085], [-.45, 1.04]], shiny(k.ring || '#c9d0d8'));
    turn([[a - .034, 1.07], [a - .031, 1.11], [a - .026, 1.11], [a - .023, 1.07]], shiny(k.ring || '#c9d0d8'));
  }
  if (k.nib) {
    turn([[.37, .9], [.385, .93], [.4, .84], [.485, .28], [.49, 0]], shiny(k.ring));
    turn([[.485, .16], [.5, 0]], shiny('#c9d0d8'));
  }
  if (k.end) turn([[.488, .7], [.5, .55], [.502, 0]], solid(k.end));
  if (k.button) turn([[-.515, 0], [-.512, .42], [-.498, .5]], solid(k.button));
  if (k.clip) { // side profile of a sprung clip, extruded and bevelled
    const x0 = -.475 * L, x1 = (a - .03) * L, y = R * 1.04;
    const sh = new THREE.Shape();
    sh.moveTo(x0, y - 1); sh.lineTo(x0, y + 4.2); sh.quadraticCurveTo((x0 + x1) / 2, y + 5.4, x1, y + 2.6);
    sh.quadraticCurveTo(x1 + 2.5, y + .6, x1 - 1, y + .2); sh.lineTo(x1 - 4, y + 1.6);
    sh.quadraticCurveTo((x0 + x1) / 2, y + 3.4, x0 + 5, y + 2.2); sh.lineTo(x0 + 5, y - 1);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 3.6, bevelThickness: .9, bevelSize: .6, bevelSegments: 3, curveSegments: 24 });
    geo.translate(0, 0, -1.8);
    group.add(new THREE.Mesh(geo, k.metalClip ? shiny(k.clip) : solid(k.clip)));
    const tipBall = new THREE.Mesh(new THREE.SphereGeometry(2.3, 24, 16), k.metalClip ? shiny(k.clip) : solid(k.clip));
    tipBall.position.set(x1 - 1.5, y + 1.6, 0); tipBall.scale.set(1.3, .8, 1.1); group.add(tipBall);
  }
  return group;
}

export { buildPen };

class Desk3D {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.gl = new THREE.WebGLRenderer({ canvas, antialias: true });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = .85;
    r.localClippingEnabled = true;
    r.shadowMap.enabled = settings.graphics !== 'low';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(), .04).texture;
    this.camera = new THREE.PerspectiveCamera(32, 1, 10, 12000);
    this.ray = new THREE.Raycaster();
    this.pens = new Map();
    this.images = new Map();
    this.busy = false;
  }

  _image(src) {
    let img = this.images.get(src);
    if (!img) {
      img = new Image();
      img.ready = new Promise((done) => {
        img.onload = () => { this.canvas.dispatchEvent(new Event('pen-model-loaded')); done(); };
        img.onerror = done;
      });
      img.src = src; this.images.set(src, img);
    }
    return img;
  }

  preloadPens(assets = []) { return Promise.all(assets.filter(Boolean).map((a) => this._image(a).ready)); }

  _build(world) {
    const { w, h, playArea: p } = world;
    const s = this.scene = new THREE.Scene();
    this.pens.clear();
    s.environment = this.env; s.environmentIntensity = .75;
    s.background = new THREE.Color('#8f896f');
    const sun = new THREE.DirectionalLight('#ffd9a0', 1.7);
    sun.position.set(-500, 900, -350); sun.castShadow = true;
    const d = Math.max(w, h) * .7;
    Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 100, far: 2500 });
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.radius = 5; sun.shadow.normalBias = 1.5;
    s.add(sun, new THREE.HemisphereLight('#dcebff', '#4a3724', .35));

    const add = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true; s.add(m); return m;
    };
    const floor = add(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: floorTex(), roughness: .72 }), 0, FLOOR, 0);
    floor.rotation.x = -Math.PI / 2; floor.castShadow = false;

    const shade = (sw, sd, x, y, z, o = .5) => { const m = soft(sw, sd, '#1c1005', o); m.position.set(x, y + .6, z); s.add(m); };
    const dark = new THREE.MeshStandardMaterial({ color: '#241a14', metalness: .6, roughness: .4 });
    const table = (cx, cz, tw, th, top, mat) => {
      shade(tw, th, cx, FLOOR, cz, .6);
      add(new RoundedBoxGeometry(tw, 26, th, 4, 7), mat, cx, top - 13, cz);
      for (const i of [-1, 1]) for (const j of [-1, 1]) add(new THREE.BoxGeometry(14, top - 26 - FLOOR, 14), dark, cx + i * (tw / 2 - 30), (top - 26 + FLOOR) / 2, cz + j * (th / 2 - 22));
    };
    const cx = p.x + p.w / 2 - w / 2, cz = p.y + p.h / 2 - h / 2;
    table(cx, cz, p.w, p.h, 0, phys('#ffffff', { map: woodTex(8, '#b56c31'), roughness: .3, clearcoat: .8, clearcoatRoughness: .14, transparent: false }));
    const wood = phys('#ffffff', { map: woodTex(21, '#6e3a1c'), roughness: .42, clearcoat: .5, transparent: false });
    const steel = phys('#cfd4d8', { metalness: 1, roughness: .18, transparent: false });
    const solid = (c, rough = .75) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
    const box = (bw, bh, bd, mat, x, y, z) => add(new RoundedBoxGeometry(bw, bh, bd, 3, Math.min(6, bh / 3)), mat, x, y, z);
    const side = Math.max(p.w / 2 + 250, w / 2 - 200);
    const tube = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', .08), 40, r, 10), mat, 0, 0, 0);
    const paper = (ink) => new THREE.MeshStandardMaterial({ roughness: .88, map: tex(512, 560, (g) => {
      const r = rand(ink.length * 97);
      g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, 512, 560);
      g.strokeStyle = '#ee9aa6'; g.lineWidth = 22; g.strokeRect(11, 11, 490, 538);
      g.fillStyle = ink; g.font = 'bold 34px serif'; g.fillText('5. Our Neighbourhood', 44, 66);
      g.fillStyle = '#bfe0ef'; g.fillRect(44, 90, 210, 160); g.fillStyle = '#6fa85a'; g.fillRect(44, 196, 210, 54);
      g.fillStyle = '#d9824b'; g.fillRect(80, 150, 70, 62); g.beginPath(); g.moveTo(70, 152); g.lineTo(115, 112); g.lineTo(160, 152); g.fill();
      g.fillStyle = '#f2c230'; g.beginPath(); g.arc(218, 122, 20, 0, 7); g.fill();
      g.fillStyle = 'rgba(40,34,30,.72)';
      for (let y = 100; y < 520; y += 17) for (let x = y < 262 ? 272 : 44, end = 468; x < end;) { const n = Math.min(12 + r() * 40, end - x); g.fillRect(x, y, n, 6); x += n + 8; }
    }) });
    const weave = (c) => { const map = tex(128, 128, (g) => {
      g.fillStyle = c; g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 128; i += 3) { g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(i, 0, 1, 128); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, i, 128, 1); }
    }); return new THREE.MeshStandardMaterial({ map, roughness: .95 }); };
    const zipper = solid('#b9bec4', .35), black = solid('#17171a', .6);
    const bottleShape = [[0, 0], [13, 0], [15, 3], [15, 14], [13.6, 17], [15, 20], [15, 46], [14, 54], [8, 62], [6.5, 66], [6.5, 70], [0, 70]].map(([r, y]) => new THREE.Vector2(r, y));
    [-270, 0, 270].forEach((z, row) => [-1, 1].forEach((i) => {
      const x = i * side;
      shade(340, 100, x, FLOOR, z, .55); shade(340, 52, x, FLOOR, z + 112, .45);
      // plank desk and bench on a bent steel pipe frame
      for (const d of [-34, 0, 34]) box(340, 9, 32.5, wood, x, -50, z + d);
      box(328, 4, 74, wood, x, -74, z); // book shelf
      for (const d of [-13, 13]) box(340, 8, 24, wood, x, -109, z + 112 + d);
      for (const e of [-150, 150]) {
        tube([[x + e, FLOOR, z - 40], [x + e, -55, z - 34], [x + e, -55, z + 34], [x + e, FLOOR, z + 40]], 4.5, black);
        tube([[x + e, FLOOR, z + 92], [x + e, -113, z + 96], [x + e, -113, z + 128], [x + e, FLOOR, z + 134]], 4, black);
        tube([[x + e, FLOOR + 18, z + 38], [x + e, FLOOR + 18, z + 96]], 3.5, black);
      }
      // open ruled notebook with a stitched spine
      box(132, 2, 72, solid(row % 2 ? '#1e4f8c' : '#8c2a23', .6), x - 66, -44, z + 2);
      for (const e of [-1, 1]) { const page = box(62, 3, 66, paper('#1d2f7a'), x - 66 + e * 31.5, -42, z + 2); page.rotation.z = e * .035; }
      box(2, 2, 66, black, x - 66, -40, z + 2);
      // printed tin compass box with a sharpened pencil
      box(88, 12, 30, phys(row % 2 ? '#c8a64a' : '#3a78b5', { metalness: .65, roughness: .3, transparent: false }), x + 68, -39, z - 22);
      box(78, 1, 20, solid('#e9e2cc', .7), x + 68, -32.5, z - 22);
      const lead = add(new THREE.CylinderGeometry(3, 3, 72, 6), solid('#e3b21f', .5), x + 66, -42.5, z + 14); lead.rotation.z = Math.PI / 2; lead.rotation.y = .3;
      for (const [c, y, turn] of [['#2e6b45', -41.5, .12], ['#b5651d', -33.5, -.1], ['#6b2d6e', -25.5, .22]].slice(0, 2 + (row + i + 1) % 2)) { // textbooks
        box(58, 2, 42, solid(c, .55), x + 128, y - 3, z - 8).rotation.y = turn;
        box(54, 5, 39, solid('#f1ead6', .9), x + 129, y + .5, z - 8).rotation.y = turn;
        box(58, 2, 42, solid(c, .55), x + 128, y + 4, z - 8).rotation.y = turn;
      }
      box(104, 2, 13, phys('#bfe3f2', { opacity: .6, roughness: .05 }), x + 30, -44, z + 40).rotation.y = -.08;
      for (let q = -4; q <= 4; q++) box(1, .4, 6, black, x + 30 + q * 11, -42.8, z + 37 - q * -.9);
      for (const ex of [-155, 155]) for (const d of [-34, 34]) add(new THREE.CylinderGeometry(3, 3, 1.5, 12), steel, x + ex, -45, z + d);
      // clear water bottle with orange flip cap, carry loop and print
      const bx = x + (row - 1) * 30 + 40, bz = z + 24, orange = solid('#f59a14', .3);
      add(new THREE.LatheGeometry(bottleShape, 48), phys('#eaf8ff', { roughness: .03, opacity: .32, envMapIntensity: 2.4, depthWrite: false }), bx, -45.5, bz);
      add(new THREE.CylinderGeometry(13.6, 13.6, 30, 40), phys('#a9dcff', { opacity: .42, roughness: .02 }), bx, -29, bz);
      add(new THREE.CylinderGeometry(15.2, 15.2, 32, 40, 1, true, -1.1, 2.2), new THREE.MeshBasicMaterial({ transparent: true, map: tex(256, 256, (g) => {
        g.textAlign = 'center'; g.font = '900 44px Arial';
        ['STAY', 'HYDRATED', 'STAY', 'HEALTHY'].forEach((t, i) => { g.fillStyle = i === 3 ? '#e07b00' : '#14161a'; g.fillText(t, 128, 58 + i * 54, 240); });
      }) }), bx, -12, bz);
      add(new THREE.CylinderGeometry(9, 9.5, 10, 32), orange, bx, 29, bz);
      add(new RoundedBoxGeometry(12, 6, 12, 3, 2.5), orange, bx, 37, bz);
      add(new THREE.TorusGeometry(9, 1.6, 10, 32), solid('#d9dde2', .4), bx + 13, 24, bz).rotation.z = .5;
      // lunch box: yellow tray, compartments, food and a red clasp
      const ly = -38, lx = x + 68, lz = z - 24, yellow = phys('#f7b815', { roughness: .25, transparent: false });
      if (row !== 1) {
        box(82, 8, 46, yellow, lx, ly - 4, lz);
        for (const [dx, dz, bw, bd] of [[0, -22, 82, 4], [0, 22, 82, 4], [-39, 0, 4, 46], [39, 0, 4, 46], [-6, 0, 3, 44], [17, 2, 46, 3]]) box(bw, 8, bd, yellow, lx + dx, ly + 3, lz + dz);
        for (const [dx, dz, c, r] of [[-30, -9, '#e9b96e', 8], [-19, 9, '#e9b96e', 9], [6, -10, '#d8432f', 6], [20, -11, '#d8432f', 5.5], [10, 12, '#6aa53a', 6], [27, 11, '#f08a24', 7]]) add(new THREE.SphereGeometry(r, 20, 14), solid(c, .5), lx + dx, ly + 2, lz + dz).scale.y = .55;
        box(20, 6, 5, solid('#d8342c', .3), lx, ly, lz + 26);
      }
      if (row === 1) { // science-class molecule model
        const at = [[0, 16, 0], [-22, 6, -6], [20, 8, -10], [6, 34, 4], [2, 5, 18]];
        at.forEach(([ax, ay, az], n) => {
          add(new THREE.SphereGeometry(n ? 6.5 : 8.5, 24, 18), phys(['#f2c81f', '#1c1c20', '#d63030', '#2458c8', '#1f9a4c'][n], { transparent: false }), lx + ax, -45 + ay, lz + az);
          if (n) tube([[lx, -29, lz], [lx + ax, -45 + ay, lz + az]], 1.6, steel);
        });
      }
    }));
    // school bags standing upright: arched padded body, front pocket, zips, mesh pockets, handle and straps
    const print = (base, panel, space) => new THREE.MeshStandardMaterial({ roughness: .85, map: tex(512, 512, (g) => {
      const r = rand(31);
      g.fillStyle = base; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) { g.fillStyle = r() > .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.14)'; g.fillRect(r() * 512, r() * 512, 3, 3); }
      if (!space) { g.fillStyle = panel; g.fillRect(70, 0, 372, 512); return; }
      for (let i = 0; i < 46; i++) {
        const x = r() * 512, y = r() * 512, k = i % 4;
        g.save(); g.translate(x, y); g.rotate(r() * 6); g.fillStyle = ['#f4f1e8', '#e8632f', '#35b6d6', '#f2c230'][k];
        if (k === 0) { g.beginPath(); g.ellipse(0, 0, 9, 22, 0, 0, 7); g.fill(); g.fillStyle = '#d63f38'; g.fillRect(-11, 12, 22, 10); }
        else { g.beginPath(); g.arc(0, 0, k === 1 ? 13 : 4, 0, 7); g.fill(); if (k === 1) { g.strokeStyle = '#f2c230'; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 0, 23, 7, 0, 0, 7); g.stroke(); } }
        g.restore();
      }
    }, [1 / 100, 1 / 130]) });
    const arch = (bw, bh, depth, mat) => {
      const sh = new THREE.Shape(), a = bw / 2;
      sh.moveTo(-a + 8, 0); sh.lineTo(a - 8, 0); sh.quadraticCurveTo(a, 0, a, 10); sh.lineTo(a, bh - a);
      sh.bezierCurveTo(a, bh + 2, -a, bh + 2, -a, bh - a); sh.lineTo(-a, 10); sh.quadraticCurveTo(-a, 0, -a + 8, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelThickness: 9, bevelSize: 7, bevelSegments: 5, curveSegments: 28 });
      geo.translate(0, 7, -depth / 2); return new THREE.Mesh(geo, mat);
    };
    [['#17244f', null, true, -side - 225, -158, .5], ['#1b1c20', '#c8232c', false, side + 225, 112, -.6], ['#17244f', null, true, -side - 225, 270, .35]].forEach(([c, panel, space, x, z, turn]) => {
      const cloth = print(c, panel, space), bag = new THREE.Group(); bag.position.set(x, FLOOR, z); bag.rotation.y = turn; s.add(bag);
      const put = (m, px, py, pz) => { m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; bag.add(m); return m; };
      const bit = (geo, mat, px, py, pz) => put(new THREE.Mesh(geo, mat), px, py, pz);
      const line = (pts, r, mat) => bit(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 48, r, 8), mat, 0, 0, 0);
      shade(120, 80, x, FLOOR, z, .7);
      put(arch(96, 132, 36, cloth), 0, 0, 0);
      put(arch(72, 62, 12, cloth), 0, 4, 28);
      line([[-37, 14, 45], [-38, 44, 45], [-24, 68, 45], [0, 74, 45], [24, 68, 45], [38, 44, 45], [37, 14, 45]], 1.6, black);
      line([[-52, 16, 8], [-53, 90, 8], [-34, 134, 8], [0, 146, 8], [34, 134, 8], [53, 90, 8], [52, 16, 8]], 1.8, black);
      for (const [px, py, pz] of [[31, 58, 48], [46, 112, 10]]) { bit(new RoundedBoxGeometry(4, 13, 2, 2, 1), zipper, px, py, pz); }
      for (const e of [-1, 1]) {
        bit(new RoundedBoxGeometry(16, 56, 32, 5, 7), weave('#14151a'), e * 58, 34, 0);
        line([[e * 18, 140, -16], [e * 36, 112, -40], [e * 40, 60, -38], [e * 34, 12, -24]], 5, black);
      }
      bit(new THREE.TorusGeometry(15, 4, 10, 24, Math.PI), black, 0, 144, -6);
    });
    // students in school uniform on the back benches
    this.students = [];
    const skin = ['#b57a55', '#cf9a72', '#99663f'].map((c) => solid(c, .62, { clearcoat: .05 }));
    const shirt = solid('#a9d3ea', .85), band = solid('#17734a', .55), navy = solid('#1d2a52', .85), hair = solid('#17100c', .42), white = solid('#f6f3ec', .5), lip = solid('#7a2f2a', .6), ribbon = solid('#b3261e', .7), shoe = solid('#111111', .4);
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 16), ball = (r) => new THREE.SphereGeometry(r, 24, 18);
    const torsoGeo = new THREE.LatheGeometry([[0, 0], [17, 0], [18, 14], [23, 38], [24, 50], [19, 59], [7, 64], [0, 64]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
    const scalp = new THREE.SphereGeometry(19, 28, 18, 0, Math.PI * 2, 0, Math.PI * .56);
    const G = { neck: cap(6.5, 8), head: ball(17.5), ear: ball(4), white: ball(3.3), iris: ball(1.7), brow: new THREE.BoxGeometry(7, 1.5, 2), nose: ball(2.3), mouth: new THREE.TorusGeometry(4.2, 1.1, 8, 16, Math.PI),
      tuft: ball(8), plait: ball(5.2), tie: new THREE.BoxGeometry(5.5, 30, 2), collar: new THREE.BoxGeometry(11, 3, 7), upper: cap(7.2, 18), fore: cap(5, 20), hand: ball(6), thigh: cap(9, 28), shin: cap(7, 34), foot: cap(6.5, 10) };
    [-270, 0, 270].forEach((z, row) => [-1, 1].forEach((i) => [-70, 70].forEach((dx, n) => {
      const kid = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), arms = [], eyes = [];
      const tone = skin[(row + n + (i + 1)) % 3], girl = (n + row) % 2 === 1;
      const part = (geo, mat, x, y, pz, to = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, pz); m.castShadow = true; to.add(m); return m; };
      const torso = part(torsoGeo, shirt, 0, 6, 0); torso.scale.z = .72;
      part(G.neck, tone, 0, 73, 0);
      part(G.tie, navy, 0, 48, -17.5).rotation.x = .08;
      for (const e of [-1, 1]) part(G.collar, navy, e * 6, 68, -9).rotation.set(.5, 0, e * -.45);
      head.position.set(0, 92, -1); head.rotation.order = 'YXZ'; body.add(head);
      part(G.head, tone, 0, 0, 0, head).scale.set(.95, 1.06, .95);
      part(scalp, hair, 0, 2, 1.5, head).rotation.x = .5;
      for (const e of [-1, 1]) {
        part(G.ear, tone, e * 16.5, -1, 1, head).scale.z = .6;
        const eye = new THREE.Group(); eye.position.set(e * 6.2, 1, -15.2); head.add(eye); eyes.push(eye);
        part(G.white, white, 0, 0, 0, eye).scale.z = .55; part(G.iris, hair, 0, 0, -1.7, eye);
        part(G.brow, hair, e * 6.2, 6.4, -16, head).rotation.z = e * -.08;
      }
      part(G.nose, tone, 0, -3.5, -16.5, head);
      for (const e of [-1, 1]) part(G.ear, tone, e * 9, -5.5, -13.2, head).scale.set(1.15, .85, .7); // cheeks
      for (let q = -3; q <= 3; q++) part(G.plait, hair, q * 4.3, 13.5 - Math.abs(q) * .9, -12.5 + Math.abs(q) * 1.1, head).scale.set(.75, .6, .7); // fringe
      part(new THREE.BoxGeometry(10, 11, 1), white, 10, 40, -16.6); part(G.white, ribbon, 10, 43, -17.4).scale.z = .35; // pocket and badge
      for (let q = 0; q < 3; q++) part(G.iris, navy, -4.5, 56 - q * 12, -17.6).scale.setScalar(.7);
      part(new THREE.CylinderGeometry(18.6, 18.6, 6, 28), black, 0, 9, 0).scale.z = .75; // belt
      const mouth = part(G.mouth, lip, 0, -8, -15.6, head); mouth.rotation.z = Math.PI;
      if (girl) {
        part(new THREE.TorusGeometry(18, 2.4, 10, 36, Math.PI), band, 0, 3, -3, head).rotation.x = -.15;
        for (const e of [-1, 1]) { for (let q = 0; q < 4; q++) part(G.plait, hair, e * (15 + q), -7 - q * 8, 7 - q, head).scale.setScalar(1 - q * .08); part(G.nose, ribbon, e * 18.5, -36, 4, head).scale.set(2, 1.2, 1.2); }
      } else for (const [tx, ty, tz] of [[-7, 16, -7], [2, 18, -8], [9, 15, -5]]) part(G.tuft, hair, tx, ty, tz, head).scale.set(1, .55, 1);
      for (const e of [-1, 1]) {
        const arm = new THREE.Group(), fore = new THREE.Group(); arm.position.set(e * 23, 56, 0); body.add(arm);
        part(G.upper, shirt, 0, -12, 0, arm);
        part(new THREE.CylinderGeometry(7.7, 7.7, 2.6, 24), navy, 0, -18, 0, arm);
        fore.position.y = -25; arm.add(fore);
        part(G.fore, tone, 0, -12, 0, fore); part(G.hand, tone, 0, -27, 0, fore).scale.set(.85, 1.1, .7);
        for (let q = 0; q < 4; q++) part(cap(1.35, 6), tone, (q - 1.5) * 2.6, -34, 0, fore);
        part(cap(1.6, 4), tone, -e * 6, -28, -1, fore).rotation.z = e * .6;
        part(new THREE.CylinderGeometry(7.6, 7.6, 3, 20), white, 0, -22, 0, arm);
        arms.push({ arm, fore, e });
        part(G.thigh, navy, e * 11, 6, -18, kid).rotation.x = Math.PI / 2;
        part(G.shin, navy, e * 11, -24, -38, kid); part(G.foot, shoe, e * 11, -48, -43, kid).rotation.x = Math.PI / 2;
      }
      kid.add(body);
      kid.position.set(i * side + dx, -102, z + 114); kid.rotation.y = i * .45; s.add(kid);
      this.students.push({ kid, body, head, arms, eyes, mouth, turn: i * .45, offset: this.students.length * 1.7 });
    })));
    // warm light through two barred windows
    for (const z of [-220, 200]) for (const i of [0, 1, 2]) {
      const m = soft(78, 250, '#ffc978', .04, THREE.AdditiveBlending);
      m.position.set(-side - 300 + i * 92, FLOOR + 1.5, z); m.rotation.z = -.35; s.add(m);
    }
    // clip planes keep the varnish reflections on the desk top
    this.clip = [[1, 0, 0, -(cx - p.w / 2)], [-1, 0, 0, cx + p.w / 2], [0, 0, 1, -(cz - p.h / 2)], [0, 0, -1, cz + p.h / 2]]
      .map(([x, y, z, k]) => new THREE.Plane(new THREE.Vector3(x, y, z), k));

    const flat = (geo, color, opacity = 1) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3; s.add(m); return m;
    };
    const dot = new THREE.CircleGeometry(1, 20);
    this.dots = Array.from({ length: 40 }, () => flat(dot, '#fff'));
    this._fit(cx, cz, p);
  }

  _fit(cx, cz, p) {
    const cam = this.camera, tilt = .42; // radians from straight down
    const dir = new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
    const target = new THREE.Vector3(cx, 0, cz);
    let dist = 1500;
    for (let i = 0; i < 6; i++) {
      cam.position.copy(dir).multiplyScalar(dist).add(target); cam.lookAt(target); cam.updateMatrixWorld();
      let worst = 0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const v = new THREE.Vector3(cx + sx * p.w / 2, 0, cz + sz * p.h / 2).project(cam);
        worst = Math.max(worst, Math.abs(v.x), Math.abs(v.y));
      }
      dist *= worst / .9;
    }
  }

  resize({ cssW, cssH, dpr, world }) {
    this.world = world;
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(cssW, cssH, false);
    this.canvas.style.width = `${cssW}px`; this.canvas.style.height = `${cssH}px`;
    this.camera.aspect = cssW / cssH; this.camera.updateProjectionMatrix();
    const key = JSON.stringify(world);
    const p = world.playArea;
    if (key !== this.key) { this.key = key; this._build(world); }
    else this._fit(p.x + p.w / 2 - world.w / 2, p.y + p.h / 2 - world.h / 2, p);
  }

  cheer() { this.cheerUntil = performance.now() + 2600; this.busy = true; }

  screenToWorld(e) {
    const b = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.camera);
    const hit = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -9), new THREE.Vector3());
    return hit ? { x: hit.x + this.world.w / 2, y: hit.z + this.world.h / 2 } : { x: 0, y: 0 };
  }

  _pen(pen) {
    let v = this.pens.get(pen.id);
    if (v && v.model === pen.modelId) return v;
    if (v) this.scene.remove(v.mesh, v.mirror, v.ring, v.ao);
    const img = this._image(pen.asset);
    if (!img.complete || !img.naturalWidth) return null;
    const mesh = buildPen(img, pen.length, pen.modelId);
    mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.renderOrder = 2; } });
    const mirror = mesh.clone();
    mirror.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone(); o.material.opacity *= .1;
      o.material.depthTest = false; o.material.depthWrite = false; o.material.clippingPlanes = this.clip;
      o.castShadow = false; o.renderOrder = 1;
    });
    const rw = pen.length + 24, rh = pen.width + 24;
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      map: tex(512, 128, (g) => { g.strokeStyle = SKIN[pen.skin] || SKIN.blue; g.lineWidth = 10; g.setLineDash([22, 16]); g.strokeRect(8, 8, 496, 112); }),
    }));
    ring.rotation.order = 'YXZ'; ring.rotation.x = -Math.PI / 2; ring.position.y = 1;
    mesh.rotation.order = mirror.rotation.order = 'YXZ';
    const ao = soft(pen.length * .9, 14, '#1c0d02', .55);
    this.scene.add(mesh, mirror, ring, ao);
    v = { model: pen.modelId, mesh, mirror, ring, ao, fell: 0 };
    this.pens.set(pen.id, v);
    return v;
  }

  draw(physics, aim, { guide = true, highlight = null } = {}) {
    const { w, h, playArea: p } = this.world;
    const now = performance.now();
    this.busy = false;
    for (const pen of physics.pens.values()) {
      const v = this._pen(pen);
      if (!v) continue;
      const q = pen.renderPose || { x: pen.body.position.x, y: pen.body.position.y, angle: pen.body.angle };
      const r = 10;
      const status = physics.penStatus(pen.id);
      const out = status.centerOut;
      v.fell = out ? v.fell || now : 0;
      const t = v.fell ? (now - v.fell) / 1000 : 0;
      const y = Math.max(FLOOR + r, r - 900 * t * t);
      if (v.fell && y > FLOOR + r) this.busy = true;
      // Tip over the hanging end (or roll off the hanging side) and slide clear of the edge.
      const air = y > FLOOR + r ? t : 0;
      const slide = Math.min(t, .6) * 90;
      const c = Math.cos(q.angle), sn = Math.sin(q.angle);
      v.mesh.position.set(q.x - w / 2 + (status.tip * c - status.roll * sn) * slide, y, q.y - h / 2 + (status.tip * sn + status.roll * c) * slide);
      v.mesh.rotation.set(air * status.roll * 4 * (1 - Math.abs(status.tip)), -q.angle, -air * status.tip * 4);
      v.mirror.visible = v.ao.visible = !v.fell;
      v.ao.position.set(q.x - w / 2, .5, q.y - h / 2 + 3); v.ao.rotation.z = -q.angle;
      v.mirror.position.set(q.x - w / 2, -r, q.y - h / 2);
      v.mirror.rotation.set(0, -q.angle, 0); v.mirror.scale.y = -1;
      v.ring.visible = pen.id === highlight;
      v.ring.position.x = q.x - w / 2; v.ring.position.z = q.y - h / 2; v.ring.rotation.y = -q.angle;
    }
    const cheering = now < (this.cheerUntil || 0);
    if (cheering) this.busy = true;
    // they watch the fastest pen, lean in while it slides, and cheer a win
    let hot = null;
    for (const pen of physics.pens.values()) if (!hot || pen.body.speed > hot.body.speed) hot = pen;
    const excited = hot && hot.body.speed > .5;
    const T = now / 1000;
    const ease = (obj, key, to, k = .12) => { obj[key] += (to - obj[key]) * k; };
    for (const { kid, body, head, arms, eyes, mouth, turn, offset } of this.students) {
      const hop = cheering ? Math.abs(Math.sin(now / 130 + offset)) : 0;
      kid.position.y = -102 + hop * 16;
      body.position.y = Math.sin(T * 2 + offset) * .8; // breathing
      ease(body.rotation, 'x', excited ? -.22 : -.05 + Math.sin(T * .6 + offset) * .04);
      const to = excited ? hot.body.position : { x: w / 2, y: h / 2 };
      let yaw = Math.atan2(kid.position.x - (to.x - w / 2), kid.position.z - (to.y - h / 2)) - turn;
      yaw = Math.max(-1, Math.min(1, Math.atan2(Math.sin(yaw), Math.cos(yaw))));
      const glance = excited || cheering ? 0 : Math.sin(T * .7 + offset * 2) * .35;
      ease(head.rotation, 'y', yaw + glance, .08);
      ease(head.rotation, 'x', cheering ? .55 : excited ? .05 : .28 + Math.sin(T * .9 + offset) * .08, .08);
      const blink = (T + offset) % 3.7 < .13 ? .15 : 1;
      for (const eye of eyes) eye.scale.y = blink;
      mouth.scale.set(cheering ? 1.25 : 1, cheering ? 2 : 1, 1);
      const clap = cheering && Math.floor(offset) % 2 === 0;
      for (const { arm, fore, e } of arms) {
        ease(arm.rotation, 'x', clap ? 1.2 : cheering ? 0 : excited ? 1 : .55, .2);
        ease(arm.rotation, 'z', clap ? e * (-.25 + Math.abs(Math.sin(now / 90)) * .3) : cheering ? e * (2.6 + Math.sin(now / 110 + offset) * .35) : e * .12, .2);
        ease(fore.rotation, 'x', clap ? .8 : cheering ? .2 : .9, .2);
      }
    }
    if (settings.graphics !== 'low') this.busy = true; // keep the class alive between shots
    let n = 0;
    const put = (x, y, size, color) => {
      const m = this.dots[n++]; if (!m) return;
      m.visible = true; m.position.set(x - w / 2, 2, y - h / 2); m.scale.set(size, size, 1); m.material.color.set(color);
    };
    if (aim) {
      const color = `hsl(${Math.round(115 - 115 * aim.power)}, 75%, 50%)`;
      for (let i = 0; i <= 12; i++) put(aim.grab.x + (aim.current.x - aim.grab.x) * i / 12, aim.grab.y + (aim.current.y - aim.grab.y) * i / 12, 2.5, '#2b1c10');
      put(aim.current.x, aim.current.y, 11, color);
      if (guide && aim.power > .02) for (let d = 20; d < 45 + aim.power * 250; d += 16) put(aim.pen.x + aim.dir.x * d, aim.pen.y + aim.dir.y * d, 4, color);
    }
    for (let i = n; i < this.dots.length; i++) this.dots[i].visible = false;
    this.gl.render(this.scene, this.camera);
  }
}

export function createDeskRenderer(canvas) {
  try { return new Desk3D(canvas); } catch (error) {
    console.warn('3D unavailable, using the 2D desk:', error);
    return new DeskRenderer(canvas);
  }
}
