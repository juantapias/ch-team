// ==========================================================================
// journey.js — recorrido 3D por la cancha de básquet y la de fútbol
// El scroll mueve la cámara detrás de la pelota; en cada parada aparece un
// reportaje "clavado" en la cancha. Al final: tiro al aro / gol.
// ==========================================================================
import * as THREE from 'three';

const C = { green: '#1F4551', greenD: '#17363f', red: '#E8491D', black: '#252525', cream: '#F8F7F3' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ==========================================================================
   Texturas
   ========================================================================== */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  return [c, c.getContext('2d')];
}
function canvasTexture(c, aniso = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

// Textura equirectangular calculada por píxel a partir de la dirección 3D
function sphereTexture(w, h, shade) {
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let j = 0; j < h; j++) {
    const lat = (0.5 - (j + 0.5) / h) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let i = 0; i < w; i++) {
      const lon = ((i + 0.5) / w) * Math.PI * 2;
      const rgb = shade(cl * Math.cos(lon), sl, cl * Math.sin(lon));
      const k = (j * w + i) * 4;
      d[k] = rgb[0]; d[k + 1] = rgb[1]; d[k + 2] = rgb[2]; d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(c, 4);
}

function basketballTexture() {
  const w = 0.026;
  return sphereTexture(512, 256, (x, y, z) => {
    if (Math.abs(x) < w || Math.abs(y) < w || Math.abs(Math.abs(z) - 0.74) < w * 1.1) return [30, 27, 25];
    const k = 1 + Math.sin(x * 190) * Math.sin(y * 210) * Math.sin(z * 170) * 0.05;
    return [232 * k, 73 * k, 29 * k];
  });
}

// Pelota de fútbol: Voronoi ponderado de los 32 centros del icosaedro truncado
function footballTexture() {
  const phi = (1 + Math.sqrt(5)) / 2, ip = 1 / phi;
  const P = [], H = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    P.push([0, a, b * phi], [a, b * phi, 0], [b * phi, 0, a]);
    for (const c of [-1, 1]) H.push([a, b, c]);
    H.push([0, a * phi, b * ip], [a * ip, 0, b * phi], [a * phi, b * ip, 0]);
  }
  const norm = (v) => { const l = Math.hypot(...v); return v.map((n) => n / l); };
  const centers = [...P.map((p) => [...norm(p), 0.2875]), ...H.map((h) => [...norm(h), 0.3648])]; // radio angular al borde
  return sphereTexture(512, 256, (x, y, z) => {
    let b1 = 9, b2 = 9, pent = false;
    for (let i = 0; i < centers.length; i++) {
      const c = centers[i];
      const s = Math.acos(clamp(x * c[0] + y * c[1] + z * c[2], -1, 1)) - c[3];
      if (s < b1) { b2 = b1; b1 = s; pent = i < 12; } else if (s < b2) b2 = s;
    }
    if (b2 - b1 < 0.024) return [120, 118, 112];
    return pent ? [34, 34, 34] : [246, 244, 238];
  });
}

function radialTexture(inner = 'rgba(0,0,0,0.6)', outer = 'rgba(0,0,0,0)') {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return canvasTexture(c);
}

async function loadMono(color) {
  try {
    const txt = await (await fetch('/assets/brand/monogram.svg')).text();
    const svg = txt.replace(/class="la"/g, `fill="${color}"`).replace(/class="logo[^"]*"/, '');
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await img.decode();
    return img;
  } catch { return null; }
}

function boardTexture() {
  const parts = [['CH TEAM', C.cream], ['●', C.red], ['MARCAS PARA LOS QUE COMPITEN EN SERIO', C.cream], ['●', C.red],
    ['@SOMOSCHTEAM', C.red], ['●', C.red], ['DEPORTE & CREATIVIDAD', C.cream], ['●', C.red]];
  const H = 128, font = "76px 'CH Display Italic', sans-serif", gap = 44;
  const [, m] = makeCanvas(8, 8); m.font = font;
  const widths = parts.map((p) => m.measureText(p[0]).width + gap);
  const W = Math.ceil(widths.reduce((a, b) => a + b, 0));
  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#0d0d0d'; ctx.fillRect(0, 0, W, H);
  ctx.font = font; ctx.textBaseline = 'middle';
  let x = gap / 2;
  parts.forEach((p, i) => { ctx.fillStyle = p[1]; ctx.fillText(p[0], x, H / 2 + 4); x += widths[i]; });
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  const tex = canvasTexture(c, 8);
  tex.wrapS = THREE.RepeatWrapping;
  return { tex, aspect: W / H };
}

/* ==========================================================================
   Piezas comunes
   ========================================================================== */
function addLights(scene, k = 1) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1c1c1c, 1.5 * k));
  const d = new THREE.DirectionalLight(0xffffff, 1.5 * k);
  d.position.set(5, 14, 8);
  scene.add(d);
}

function addBoards(scene, board, segs, h) {
  const texs = [];
  for (const s of segs) {
    const t = board.tex.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = s.len / (h * board.aspect);
    t.offset.x = Math.random();
    texs.push(t);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.len, h), new THREE.MeshBasicMaterial({ map: t }));
    m.position.set(s.x, h / 2 + 0.02, s.z);
    m.rotation.y = s.ry;
    scene.add(m);
    const back = new THREE.Mesh(new THREE.BoxGeometry(s.len, h, 0.12), new THREE.MeshBasicMaterial({ color: '#0b0b0b' }));
    back.position.copy(m.position); back.rotation.y = s.ry; back.translateZ(-0.07);
    scene.add(back);
  }
  return (dt) => texs.forEach((t) => (t.offset.x += dt * 0.035));
}

function addCrowd(scene, rows, size) {
  const pos = [], col = [];
  for (const r of rows) {
    const len = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
    for (let k = 0; k < r.rows; k++) {
      const n = Math.round(len * r.density);
      for (let i = 0; i < n; i++) {
        const u = Math.random();
        const off = k * r.step + Math.random() * r.step * 0.3;
        pos.push(lerp(r.a[0], r.b[0], u) + r.out[0] * off, r.y0 + k * r.rise + Math.random() * r.rise * 0.4, lerp(r.a[1], r.b[1], u) + r.out[1] * off);
        const q = Math.random();
        let c;
        if (q < 0.1) c = [0.9, 0.88, 0.84];
        else if (q < 0.19) c = [0.86, 0.27, 0.11];
        else if (q < 0.25) c = [0.16, 0.34, 0.4];
        else { const g = 0.1 + Math.random() * 0.18; c = [g, g, g]; }
        col.push(...c);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size, vertexColors: true })));

  // flashes de cámaras en la tribuna
  const N = 26, fp = new Float32Array(N * 3), fc = new Float32Array(N * 3), life = new Float32Array(N);
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  const flashes = new THREE.Points(fg, new THREE.PointsMaterial({ size: size * 4, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  flashes.frustumCulled = false;
  scene.add(flashes);
  const count = pos.length / 3;
  return (dt) => {
    for (let i = 0; i < N; i++) {
      life[i] -= dt;
      if (life[i] <= 0 && Math.random() < dt * 0.35) {
        const j = ((Math.random() * count) | 0) * 3;
        fp[i * 3] = pos[j]; fp[i * 3 + 1] = pos[j + 1] + 0.1; fp[i * 3 + 2] = pos[j + 2];
        life[i] = 0.09;
      }
      const v = Math.max(0, life[i]) / 0.09;
      fc[i * 3] = fc[i * 3 + 1] = fc[i * 3 + 2] = v;
    }
    fg.attributes.position.needsUpdate = true;
    fg.attributes.color.needsUpdate = true;
  };
}

function gridLines(nu, nv, fn, mat) {
  const pos = new Float32Array(nu * nv * 3), base = new Float32Array(nu * nv * 3), idx = [], o = V();
  for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
    const i = v * nu + u;
    fn(u / (nu - 1), v / (nv - 1), o);
    base[i * 3] = o.x; base[i * 3 + 1] = o.y; base[i * 3 + 2] = o.z;
    if (u < nu - 1) idx.push(i, i + 1);
    if (v < nv - 1) idx.push(i, i + nu);
  }
  pos.set(base);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  const line = new THREE.LineSegments(g, mat);
  line.frustumCulled = false;
  return { line, pos, base, attr: g.attributes.position };
}

/* ==========================================================================
   Cancha de básquet
   ========================================================================== */
function basketFloor(mono, aniso) {
  const PX = 60, W = 21, L = 34;
  const [c, ctx] = makeCanvas(W * PX, L * PX);
  const X = (x) => (x + W / 2) * PX, Y = (z) => (z + L / 2) * PX, M = (m) => m * PX;

  ctx.fillStyle = '#1b1b1b'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = C.green; ctx.fillRect(X(-7.5), Y(-14), M(15), M(28));
  // tablas del parquet
  for (let x = -7.5, i = 0; x < 7.5; x += 0.25, i++) {
    ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.035)';
    ctx.fillRect(X(x), Y(-14), M(0.25), M(28));
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let z = -14 + ((i * 1.37) % 2.4); z < 14; z += 2.4) ctx.fillRect(X(x), Y(z), M(0.25), 1.5);
  }
  // pintura y círculo central
  ctx.fillStyle = C.red;
  ctx.fillRect(X(-2.45), Y(-14), M(4.9), M(5.8));
  ctx.fillRect(X(-2.45), Y(8.2), M(4.9), M(5.8));
  ctx.fillStyle = C.greenD;
  ctx.beginPath(); ctx.arc(X(0), Y(0), M(1.8), 0, Math.PI * 2); ctx.fill();
  if (mono) { const s = M(2.3); ctx.drawImage(mono, X(0) - s / 2, Y(0) - (s * 222 / 203) / 2, s, s * 222 / 203); }

  // líneas
  ctx.strokeStyle = C.cream; ctx.lineWidth = M(0.06);
  ctx.strokeRect(X(-7.5), Y(-14), M(15), M(28));
  ctx.beginPath(); ctx.moveTo(X(-7.5), Y(0)); ctx.lineTo(X(7.5), Y(0)); ctx.stroke();
  ctx.beginPath(); ctx.arc(X(0), Y(0), M(1.8), 0, Math.PI * 2); ctx.stroke();
  const a = Math.atan2(Math.sqrt(6.75 ** 2 - 6.6 ** 2), 6.6);
  for (const s of [-1, 1]) {
    const zb = s * 12.425, ft = s * 8.2;
    ctx.strokeRect(X(-2.45), Y(Math.min(s * 14, ft)), M(4.9), M(5.8));
    ctx.beginPath(); ctx.arc(X(0), Y(ft), M(1.8), 0, Math.PI * 2); ctx.stroke();
    // triple
    ctx.beginPath();
    if (s < 0) ctx.arc(X(0), Y(zb), M(6.75), a, Math.PI - a);
    else ctx.arc(X(0), Y(zb), M(6.75), Math.PI + a, Math.PI * 2 - a);
    ctx.stroke();
    const zEnd = zb - s * Math.sqrt(6.75 ** 2 - 6.6 ** 2);
    ctx.beginPath();
    ctx.moveTo(X(-6.6), Y(s * 14)); ctx.lineTo(X(-6.6), Y(zEnd));
    ctx.moveTo(X(6.6), Y(s * 14)); ctx.lineTo(X(6.6), Y(zEnd));
    ctx.stroke();
    // zona restringida
    ctx.beginPath();
    if (s < 0) ctx.arc(X(0), Y(zb), M(1.25), 0, Math.PI); else ctx.arc(X(0), Y(zb), M(1.25), Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  // textos del perímetro
  ctx.fillStyle = 'rgba(248,247,243,0.55)';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `${M(0.9)}px 'CH Display Italic', sans-serif`;
  for (const [x, rot, txt] of [[-8.5, -Math.PI / 2, 'CH TEAM · DEPORTE & CREATIVIDAD'], [8.5, Math.PI / 2, 'MARCAS PARA LOS QUE COMPITEN EN SERIO']]) {
    ctx.save(); ctx.translate(X(x), Y(0)); ctx.rotate(rot); ctx.fillText(txt, 0, 0); ctx.restore();
  }
  ctx.font = `${M(1.1)}px 'CH Display Italic', sans-serif`;
  ctx.fillText('@SOMOSCHTEAM', X(0), Y(-15.2));
  return canvasTexture(c, aniso);
}

function hoopNet(center) {
  const K = 6, N = 16, base = [];
  for (let k = 0; k < K; k++) {
    const y = center.y - k * 0.085, r = lerp(0.225, 0.13, k / (K - 1));
    for (let i = 0; i < N; i++) base.push({ k, a: ((i + (k % 2) * 0.5) / N) * Math.PI * 2, r, y });
  }
  const pos = new Float32Array(K * N * 3), idx = [];
  for (let k = 0; k < K - 1; k++) for (let i = 0; i < N; i++) {
    const a = k * N + i;
    idx.push(a, (k + 1) * N + i, a, (k + 1) * N + (k % 2 ? (i + 1) % N : (i - 1 + N) % N));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  const line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: C.cream, transparent: true, opacity: 0.85 }));
  line.frustumCulled = false;
  const update = (time, amp, ball, R) => {
    base.forEach((p, i) => {
      let r = p.r * (1 + amp * 0.22 * Math.sin(time * 22 + p.k * 1.3));
      const y = p.y - amp * 0.1 * (p.k / (K - 1));
      const dy = ball.y - y;
      if (Math.abs(dy) < R && Math.hypot(ball.x - center.x, ball.z - center.z) < 0.25) r = Math.max(r, Math.sqrt(R * R - dy * dy) + 0.012);
      pos[i * 3] = center.x + Math.cos(p.a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = center.z + Math.sin(p.a) * r;
    });
    g.attributes.position.needsUpdate = true;
  };
  return { line, update };
}

function addHoop(scene, s) {
  const zb = s * 12.425, zBoard = s * 12.8, zPole = s * 15.4;
  const dark = new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.6 });
  const red = new THREE.MeshStandardMaterial({ color: C.red, roughness: 0.4, metalness: 0.2 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2286, 0.014, 8, 40), red);
  rim.rotation.x = Math.PI / 2; rim.position.set(0, 3.05, zb);
  scene.add(rim);
  const link = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.16), red);
  link.position.set(0, 3.05, (zBoard + zb + s * 0.2286) / 2);
  scene.add(link);

  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.05),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
  board.position.set(0, 2.9 + 0.525, zBoard);
  scene.add(board);
  const edge = new THREE.LineBasicMaterial({ color: C.cream });
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(board.geometry), edge);
  frame.position.copy(board.position);
  scene.add(frame);
  const sq = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.59, 0.45)), new THREE.LineBasicMaterial({ color: C.red }));
  sq.position.set(0, 3.05 + 0.15 + 0.225 - 0.15, zBoard + (s < 0 ? 0.005 : -0.005));
  scene.add(sq);

  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.1, 0.22), dark);
  pole.position.set(0, 2.05, zPole); scene.add(pole);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.8, 0.36), red);
  pad.position.set(0, 0.9, zPole); scene.add(pad);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, Math.abs(zPole - zBoard)), dark);
  arm.position.set(0, 3.7, (zPole + zBoard) / 2); scene.add(arm);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 1.6), dark);
  base.position.set(0, 0.15, zPole + s * 0.4); scene.add(base);

  const net = hoopNet(V(0, 3.05, zb));
  scene.add(net.line);
  net.update(0, 0, V(0, -9, 0), 0.2);
  return net;
}

function buildBasket(mono, board, aniso) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#121212');
  scene.fog = new THREE.Fog('#121212', 24, 64);
  addLights(scene);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(21, 34), new THREE.MeshStandardMaterial({ map: basketFloor(mono, aniso), roughness: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const farNet = addHoop(scene, -1);
  addHoop(scene, 1);
  const boards = addBoards(scene, board, [
    { x: -9.7, z: 0, len: 30, ry: Math.PI / 2 },
    { x: 9.7, z: 0, len: 30, ry: -Math.PI / 2 },
    { x: 0, z: -16.8, len: 19, ry: 0 },
    { x: 0, z: 16.8, len: 19, ry: Math.PI },
  ], 0.8);
  const crowd = addCrowd(scene, [
    { a: [-10.6, -16], b: [-10.6, 16], out: [-1, 0], rows: 9, step: 0.85, rise: 0.5, y0: 0.6, density: 5 },
    { a: [10.6, -16], b: [10.6, 16], out: [1, 0], rows: 9, step: 0.85, rise: 0.5, y0: 0.6, density: 5 },
    { a: [-10, -17.8], b: [10, -17.8], out: [0, -1], rows: 9, step: 0.85, rise: 0.5, y0: 0.6, density: 5 },
    { a: [-10, 17.8], b: [10, 17.8], out: [0, 1], rows: 9, step: 0.85, rise: 0.5, y0: 0.6, density: 5 },
  ], 0.16);

  return {
    scene,
    tick(dt) { boards(dt); crowd(dt); },
    net(time, amp, ball, R) { farNet.update(time, amp, ball, R); },
  };
}

/* ==========================================================================
   Cancha de fútbol
   ========================================================================== */
function pitchFloor(mono, aniso) {
  const PX = 14, W = 84, L = 124;
  const [c, ctx] = makeCanvas(W * PX, L * PX);
  const X = (x) => (x + W / 2) * PX, Y = (z) => (z + L / 2) * PX, M = (m) => m * PX;
  ctx.fillStyle = '#132e36'; ctx.fillRect(0, 0, c.width, c.height);
  for (let z = -56, i = 0; z < 56; z += 5.25, i++) {
    ctx.fillStyle = i % 2 ? '#1c414d' : C.green;
    ctx.fillRect(X(-38), Y(z), M(76), M(5.25) + 1);
  }
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }
  ctx.save();
  ctx.globalAlpha = 0.09; ctx.fillStyle = C.cream;
  ctx.font = `${M(8.5)}px 'CH Display', sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('CH TEAM', X(0), Y(-26));
  ctx.fillText('CH TEAM', X(0), Y(26));
  ctx.restore();

  ctx.strokeStyle = 'rgba(248,247,243,0.92)'; ctx.fillStyle = 'rgba(248,247,243,0.92)';
  ctx.lineWidth = M(0.15);
  ctx.strokeRect(X(-34), Y(-52.5), M(68), M(105));
  ctx.beginPath(); ctx.moveTo(X(-34), Y(0)); ctx.lineTo(X(34), Y(0)); ctx.stroke();
  ctx.beginPath(); ctx.arc(X(0), Y(0), M(9.15), 0, Math.PI * 2); ctx.stroke();
  const dot = (x, z) => { ctx.beginPath(); ctx.arc(X(x), Y(z), M(0.25), 0, Math.PI * 2); ctx.fill(); };
  dot(0, 0);
  const ha = Math.acos(5.5 / 9.15);
  for (const s of [-1, 1]) {
    const zg = s * 52.5, inn = -s;
    ctx.strokeRect(X(-20.16), Y(Math.min(zg, zg + inn * 16.5)), M(40.32), M(16.5));
    ctx.strokeRect(X(-9.16), Y(Math.min(zg, zg + inn * 5.5)), M(18.32), M(5.5));
    dot(0, zg + inn * 11);
    const mid = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    ctx.beginPath(); ctx.arc(X(0), Y(zg + inn * 11), M(9.15), mid - ha, mid + ha); ctx.stroke();
  }
  [[-34, -52.5, 0], [34, -52.5, Math.PI / 2], [-34, 52.5, -Math.PI / 2], [34, 52.5, Math.PI]].forEach(([x, z, a0]) => {
    ctx.beginPath(); ctx.arc(X(x), Y(z), M(1), a0, a0 + Math.PI / 2); ctx.stroke();
  });
  return canvasTexture(c, aniso);
}

function addGoal(scene, s, animated) {
  const z0 = s * 52.5, dir = s, w = 7.32, h = 2.44, d = 2.0, top = 1.1;
  const white = new THREE.MeshStandardMaterial({ color: C.cream, roughness: 0.4 });
  for (const x of [-w / 2, w / 2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 12), white);
    post.position.set(x, h / 2, z0); scene.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w + 0.12, 12), white);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, h, z0); scene.add(bar);

  const mat = new THREE.LineBasicMaterial({ color: C.cream, transparent: true, opacity: 0.42 });
  const L1 = top, L2 = Math.hypot(d - top, h);
  const surf = (u, v, o) => {
    const x = -w / 2 + w * u, sv = v * (L1 + L2);
    if (sv < L1) o.set(x, h, z0 + dir * sv);
    else { const t = (sv - L1) / L2; o.set(x, h * (1 - t), z0 + dir * (top + (d - top) * t)); }
  };
  const back = gridLines(37, 18, surf, mat);
  scene.add(back.line);
  for (const sx of [-w / 2, w / 2]) {
    const side = gridLines(10, 13, (u, v, o) => {
      const y = h * (1 - v);
      const zp = y >= h - 1e-6 ? top : top + (d - top) * (1 - y / h);
      o.set(sx, y, z0 + dir * zp * u);
    }, mat);
    scene.add(side.line);
  }
  if (!animated) return () => {};
  return (ball, R, time, hitT) => {
    const { pos, base, attr } = back;
    const wob = hitT > 0 && time - hitT < 2.5 ? 0.16 * Math.exp(-3 * (time - hitT)) * Math.sin((time - hitT) * 16) : 0;
    for (let i = 0; i < pos.length; i += 3) {
      const bx = base[i], by = base[i + 1], bz = base[i + 2];
      const g = Math.exp(-((bx - ball.x) ** 2 + (by - ball.y) ** 2) / (2 * 0.6 * 0.6));
      const pen = dir < 0 ? clamp(bz - (ball.z - R), 0, 0.9) : 0;
      pos[i] = bx; pos[i + 1] = by;
      pos[i + 2] = bz + dir * (pen + wob) * g;
    }
    attr.needsUpdate = true;
  };
}

function buildFutbol(mono, board, aniso) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f1416');
  scene.fog = new THREE.Fog('#0f1416', 70, 190);
  addLights(scene, 0.95);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(84, 124), new THREE.MeshStandardMaterial({ map: pitchFloor(mono, aniso), roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  if (mono) {
    const [mc, mctx] = makeCanvas(1024, 1024 * 222 / 203);
    mctx.drawImage(mono, 0, 0, mc.width, mc.height);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5 * 222 / 203),
      new THREE.MeshStandardMaterial({ map: canvasTexture(mc, aniso), transparent: true, opacity: 0.88, roughness: 0.9, depthWrite: false }));
    decal.rotation.x = -Math.PI / 2;
    decal.position.y = 0.01;
    scene.add(decal);
  }

  const goalNet = addGoal(scene, -1, true);
  addGoal(scene, 1, false);

  // banderines
  const flagMat = new THREE.MeshBasicMaterial({ color: C.red, side: THREE.DoubleSide });
  const poleMat = new THREE.MeshStandardMaterial({ color: C.cream });
  for (const [x, z] of [[-34, -52.5], [34, -52.5], [-34, 52.5], [34, 52.5]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), poleMat);
    p.position.set(x, 0.8, z); scene.add(p);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.34), flagMat);
    f.position.set(x + Math.sign(-x) * 0.26, 1.42, z); scene.add(f);
  }

  // torres de iluminación
  const glow = radialTexture('rgba(255,250,235,0.9)', 'rgba(255,250,235,0)');
  for (const [x, z] of [[-48, -64], [48, -64], [-48, 64], [48, 64]]) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.9, 34, 0.9), new THREE.MeshBasicMaterial({ color: '#1c1c1c' }));
    pole.position.set(x, 17, z); scene.add(pole);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 0.6), new THREE.MeshBasicMaterial({ color: '#fffaf0', fog: false }));
    panel.position.set(x, 35, z); panel.lookAt(0, 0, 0); scene.add(panel);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 }));
    sp.position.copy(panel.position); sp.scale.set(26, 26, 1); scene.add(sp);
  }

  const boards = addBoards(scene, board, [
    { x: -37, z: 0, len: 104, ry: Math.PI / 2 },
    { x: 37, z: 0, len: 104, ry: -Math.PI / 2 },
    { x: 0, z: -57, len: 64, ry: 0 },
    { x: 0, z: 57, len: 64, ry: Math.PI },
  ], 1.0);
  const crowd = addCrowd(scene, [
    { a: [-39, -56], b: [-39, 56], out: [-1, 0], rows: 16, step: 0.95, rise: 0.62, y0: 1.2, density: 2.2 },
    { a: [39, -56], b: [39, 56], out: [1, 0], rows: 16, step: 0.95, rise: 0.62, y0: 1.2, density: 2.2 },
    { a: [-38, -59], b: [38, -59], out: [0, -1], rows: 16, step: 0.95, rise: 0.62, y0: 1.2, density: 2.2 },
    { a: [-38, 59], b: [38, 59], out: [0, 1], rows: 16, step: 0.95, rise: 0.62, y0: 1.2, density: 2.2 },
  ], 0.42);

  return {
    scene,
    tick(dt) { boards(dt); crowd(dt); },
    net: goalNet,
  };
}

/* ==========================================================================
   Recorridos (cámara + pelota + paradas)
   ========================================================================== */
const BASKET = (() => {
  const R = 0.2;
  const stop = (bx, bz, side, card, t) => ({ t, card, ball: [bx, bz],
    cam: [bx - side * 1.3, 2.3, bz + 4.6], look: [bx + side * 0.9, 0.95, bz - 2.6], anchor: [bx + side * 2.5, 1.0, bz - 1.6] });
  const last = [1.4, -9.6];
  const rim = V(0, 3.1, -12.425), release = V(last[0] - 0.05, 2.2, last[1] - 0.1);
  return {
    R, pull: 2.6, hitAt: 0.84, mapBox: '-8.5 -15 17 30',
    dribble: (time) => 0.8 * Math.abs(Math.sin(time * 4.4)),
    keys: [
      { t: 0, cam: [0, 16, 11], look: [0, 0, -1.5], ball: [0, 3] },
      stop(0, -0.4, -1, 0, 0.12),
      stop(4.4, -5.2, -1, 1, 0.31),
      stop(-3.6, -7.4, 1, 2, 0.49),
      stop(last[0], last[1], -1, 3, 0.66),
      { t: 0.84, cam: [1.7, 2.1, -5.4], look: [0.2, 2.9, -12.4], ball: last },
      { t: 1, cam: [0.8, 2.5, -6.4], look: [0, 2.8, -12.4], ball: last },
    ],
    shot: {
      t0: 0.73, t1: 0.92,
      fn(f, out) {
        if (f < 0.18) { const s = smooth(f / 0.18); out.set(last[0], lerp(R + 0.35, 2.2, s), lerp(last[1], last[1] - 0.1, s)); }
        else if (f < 0.82) { const s = (f - 0.18) / 0.64; out.lerpVectors(release, rim, s); out.y += 1.7 * 4 * s * (1 - s); }
        else { const s = (f - 0.82) / 0.18; out.set(lerp(rim.x, 0.05, s), lerp(rim.y, R, s * s), lerp(rim.z, -12.1, s)); }
        return out;
      },
    },
    backspin: true,
    map(svg) {
      return `<rect x="-7.5" y="-14" width="15" height="28"/><line x1="-7.5" y1="0" x2="7.5" y2="0"/><circle cx="0" cy="0" r="1.8"/>
        <rect x="-2.45" y="-14" width="4.9" height="5.8"/><rect x="-2.45" y="8.2" width="4.9" height="5.8"/>
        <path d="M-6.6 -14V-11 A6.75 6.75 0 0 0 6.6 -11V-14M-6.6 14V11 A6.75 6.75 0 0 1 6.6 11V14"/>`;
    },
  };
})();

const FUTBOL = (() => {
  const R = 0.3, k = 1.6;
  const stop = (bx, bz, side, card, t) => ({ t, card, ball: [bx, bz],
    cam: [bx - side * 1.3 * k, 2.3 * k, bz + 4.6 * k], look: [bx + side * 0.9 * k, 0.95, bz - 2.6 * k], anchor: [bx + side * 2.5 * k, 1.0 * k, bz - 1.6 * k] });
  const spot = [0, -41.5];
  const S = V(spot[0], R, spot[1]), T = V(2.7, 1.95, -52.4), N = V(2.75, 1.55, -54.0), E = V(2.5, R, -53.5);
  return {
    R, pull: 5, hitAt: 0.62, mapBox: '-37 -56 74 112',
    dribble: () => 0,
    keys: [
      { t: 0, cam: [0, 46, 34], look: [0, 0, -10], ball: [0, 4] },
      stop(0, -0.5, -1, 0, 0.12),
      stop(-13, -17, 1, 1, 0.31),
      stop(12, -29, -1, 2, 0.49),
      { t: 0.66, card: 3, ball: spot, cam: [-1.6, 2.6, -34], look: [0.8, 1.2, -52.5], anchor: [-4.2, 1.6, -44] },
      { t: 0.84, cam: [-0.8, 2.1, -36.5], look: [1.8, 1.5, -53], ball: spot },
      { t: 1, cam: [0.5, 2.0, -43], look: [2.2, 1.5, -53.5], ball: spot },
    ],
    shot: {
      t0: 0.72, t1: 0.92,
      fn(f, out) {
        if (f < 0.6) { const s = f / 0.6; out.lerpVectors(S, T, s); out.y += 0.8 * 4 * s * (1 - s); }
        else if (f < 0.8) out.lerpVectors(T, N, smooth((f - 0.6) / 0.2));
        else { const s = (f - 0.8) / 0.2; out.set(lerp(N.x, E.x, s), lerp(N.y, E.y, s * s), lerp(N.z, E.z, s)); }
        return out;
      },
    },
    backspin: false,
    map() {
      return `<rect x="-34" y="-52.5" width="68" height="105"/><line x1="-34" y1="0" x2="34" y2="0"/><circle cx="0" cy="0" r="9.15"/>
        <rect x="-20.16" y="-52.5" width="40.32" height="16.5"/><rect x="-20.16" y="36" width="40.32" height="16.5"/>
        <rect x="-9.16" y="-52.5" width="18.32" height="5.5"/><rect x="-9.16" y="47" width="18.32" height="5.5"/>`;
    },
  };
})();

/* ==========================================================================
   Controlador
   ========================================================================== */
export async function initJourneys() {
  const canvas = document.getElementById('world');
  const fadeEl = document.getElementById('worldFade');
  const sections = [...document.querySelectorAll('.journey')];
  if (!canvas || !sections.length) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    document.documentElement.classList.add('no-webgl');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 500);

  try { await Promise.all([document.fonts.load("80px 'CH Display Italic'"), document.fonts.load("80px 'CH Display'")]); } catch { /* fallback */ }
  const mono = await loadMono(C.cream);
  const board = boardTexture();
  const shadowTex = radialTexture('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)');
  const textures = { basket: basketballTexture(), futbol: footballTexture() };

  const tmp = { cam: V(), look: V(), dir: V(), q: new THREE.Quaternion(), axis: V(), proj: V(), floorP: V() };
  let W = 1, H = 1, narrow = false;

  const sports = sections.map((sec) => {
    const kind = sec.dataset.sport;
    const cfg = kind === 'basket' ? BASKET : FUTBOL;
    const world = kind === 'basket' ? buildBasket(mono, board, aniso) : buildFutbol(mono, board, aniso);
    const { scene } = world;

    const ball = new THREE.Mesh(new THREE.SphereGeometry(cfg.R, 48, 32), new THREE.MeshStandardMaterial({ map: textures[kind], roughness: kind === 'basket' ? 0.7 : 0.45 }));
    scene.add(ball);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);

    const toV = (a, y = 0) => (a.length === 3 ? V(...a) : V(a[0], y, a[1]));
    const camCurve = new THREE.CatmullRomCurve3(cfg.keys.map((k) => toV(k.cam)), false, 'centripetal');
    const lookCurve = new THREE.CatmullRomCurve3(cfg.keys.map((k) => toV(k.look)), false, 'centripetal');
    const ballCurve = new THREE.CatmullRomCurve3(cfg.keys.map((k) => toV(k.ball)), false, 'centripetal');

    // paradas con reportaje
    const pinsSvg = sec.querySelector('.journey__pins');
    const stops = cfg.keys.filter((k) => k.card !== undefined).map((k) => {
      const anchor = toV(k.anchor);
      const marker = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.34, 48), new THREE.MeshBasicMaterial({ color: C.red, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      const dotM = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), new THREE.MeshBasicMaterial({ color: C.cream, transparent: true, depthWrite: false }));
      ring.rotation.x = dotM.rotation.x = -Math.PI / 2;
      marker.add(ring, dotM);
      const sc = kind === 'basket' ? 1 : 1.8;
      marker.scale.setScalar(sc);
      marker.position.set(anchor.x, 0.015, anchor.z);
      scene.add(marker);
      const ns = 'http://www.w3.org/2000/svg';
      const line = document.createElementNS(ns, 'line');
      const head = document.createElementNS(ns, 'circle');
      head.setAttribute('r', '4');
      pinsSvg.append(line, head);
      const el = sec.querySelector(`[data-stop="${k.card}"]`);
      return { t: k.t, anchor, marker, ring, el, line, head, w: 0, h: 0, o: -1 };
    });

    // minimapa
    const map = sec.querySelector('.journey__map');
    map.setAttribute('viewBox', cfg.mapBox);
    const path = ballCurve.getPoints(80).map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`).join(' ');
    map.innerHTML = `<g class="m-court">${cfg.map()}</g><polyline class="m-path" points="${path}"/>` +
      stops.map((s, i) => { const b = cfg.keys.find((k) => k.card === i).ball; return `<circle class="m-stop" cx="${b[0]}" cy="${b[1]}" r="${kind === 'basket' ? 0.9 : 3}"/>`; }).join('') +
      `<circle class="m-dot" r="${kind === 'basket' ? 0.8 : 2.8}"/>`;
    const mapDot = map.querySelector('.m-dot');

    return {
      kind, cfg, sec, world, scene, ball, shadow, camCurve, lookCurve, ballCurve, stops, mapDot,
      intro: sec.querySelector('.journey__intro'),
      finale: sec.querySelector('.journey__finale'),
      chapter: sec.querySelector('[data-chapter]'),
      bar: sec.querySelector('.journey__bar i'),
      p: 0, target: 0, prevBall: V(0, -99, 0), lastF: 0, hitT: -1, finaleOn: false, visible: false,
    };
  });

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    narrow = W < 720;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = camera.aspect < 0.8 ? 64 : 50;
    camera.updateProjectionMatrix();
    sports.forEach((sp) => sp.stops.forEach((s) => { s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; s.o = -1; }));
  }
  resize();
  window.addEventListener('resize', resize);

  function progressOf(sp) {
    const r = sp.sec.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - H), 0, 1);
  }

  function update(sp, dt, time) {
    const cfg = sp.cfg, keys = cfg.keys;
    const p = sp.p;
    const n = keys.length;
    let i = 0;
    while (i < n - 2 && p >= keys[i + 1].t) i++;
    const s = smooth((p - keys[i].t) / (keys[i + 1].t - keys[i].t));
    const u = (i + s) / (n - 1);

    // cámara
    sp.camCurve.getPoint(u, tmp.cam);
    sp.lookCurve.getPoint(u, tmp.look);
    if (camera.aspect < 0.9) {
      tmp.dir.subVectors(tmp.cam, tmp.look).normalize();
      tmp.cam.addScaledVector(tmp.dir, cfg.pull * (1 - p * 0.3));
    }
    tmp.cam.x += Math.sin(time * 0.55) * 0.04;
    tmp.cam.y += Math.sin(time * 0.8) * 0.03;
    camera.position.copy(tmp.cam);
    camera.lookAt(tmp.look);

    // pelota
    const b = sp.ball.position;
    let airborne = false;
    if (p < cfg.shot.t0) {
      sp.ballCurve.getPoint(u, b);
      b.y = cfg.R + cfg.dribble(time);
    } else {
      const f = clamp((p - cfg.shot.t0) / (cfg.shot.t1 - cfg.shot.t0), 0, 1);
      cfg.shot.fn(f, b);
      airborne = b.y > cfg.R + 0.05;
      if (sp.lastF < cfg.hitAt && f >= cfg.hitAt) sp.hitT = time;
      sp.lastF = f;
    }
    if (p < cfg.shot.t0) sp.lastF = 0;
    const dx = b.x - sp.prevBall.x, dz = b.z - sp.prevBall.z;
    const dist = Math.hypot(dx, dz);
    if (sp.prevBall.y > -50 && dist > 1e-5 && dist < 5) {
      tmp.axis.set(dz, 0, -dx).normalize();
      const ang = (dist / cfg.R) * (airborne && cfg.backspin ? -0.6 : 1);
      tmp.q.setFromAxisAngle(tmp.axis, ang);
      sp.ball.quaternion.premultiply(tmp.q);
    }
    sp.prevBall.copy(b);
    const hgt = Math.max(0, b.y - cfg.R);
    const ss = cfg.R * 2.6 * (1 + hgt * 0.35);
    sp.shadow.scale.set(ss, ss, 1);
    sp.shadow.position.set(b.x, 0.01, b.z);
    sp.shadow.material.opacity = clamp(1 - hgt * 0.25, 0.15, 1);

    // redes
    if (sp.kind === 'basket') {
      const amp = sp.hitT > 0 ? Math.exp(-3 * (time - sp.hitT)) : 0;
      sp.world.net(time, amp, b, cfg.R);
    } else sp.world.net(b, cfg.R, time, sp.hitT);
    sp.world.tick(dt);

    // reportajes
    let chapter = 0, best = 0.4;
    camera.updateMatrixWorld();
    sp.stops.forEach((st, idx) => {
      const o = 1 - smooth((Math.abs(p - st.t) - 0.04) / 0.05);
      st.ring.material.opacity = 0.35 + 0.65 * o;
      st.marker.scale.setScalar((sp.kind === 'basket' ? 1 : 1.8) * (1 + 0.12 * Math.sin(time * 3 + idx)));
      if (o > best) { best = o; chapter = idx + 1; }
      const el = st.el;
      if (o <= 0.001) {
        if (st.o !== 0) { el.style.opacity = 0; el.classList.remove('is-on'); st.line.style.opacity = 0; st.head.style.opacity = 0; st.o = 0; }
        return;
      }
      st.o = o;
      el.style.opacity = o.toFixed(3);
      el.classList.toggle('is-on', o > 0.5);
      if (narrow) {
        el.style.transform = `translate3d(0, ${((1 - o) * 24).toFixed(1)}px, 0)`;
        return;
      }
      tmp.proj.copy(st.anchor).project(camera);
      tmp.floorP.set(st.anchor.x, 0, st.anchor.z).project(camera);
      if (tmp.proj.z > 1 || tmp.floorP.z > 1) { el.style.opacity = 0; return; }
      const ax = (tmp.proj.x + 1) / 2 * W, ay = (1 - tmp.proj.y) / 2 * H;
      const fx = (tmp.floorP.x + 1) / 2 * W, fy = (1 - tmp.floorP.y) / 2 * H;
      const x = clamp(ax - st.w / 2, 20, W - st.w - 20);
      const y = clamp(ay - st.h - 16, 110, H - st.h - 70);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + (1 - o) * 20).toFixed(1)}px, 0)`;
      st.line.setAttribute('x1', fx); st.line.setAttribute('y1', fy);
      st.line.setAttribute('x2', clamp(ax, x + 16, x + st.w - 16)); st.line.setAttribute('y2', y + st.h + (1 - o) * 20);
      st.head.setAttribute('cx', fx); st.head.setAttribute('cy', fy);
      st.line.style.opacity = st.head.style.opacity = o.toFixed(3);
    });
    sp.chapter.textContent = chapter ? String(chapter).padStart(2, '0') : '--';
    sp.bar.style.transform = `scaleX(${p.toFixed(4)})`;
    sp.mapDot.setAttribute('cx', b.x.toFixed(2));
    sp.mapDot.setAttribute('cy', b.z.toFixed(2));

    // intro y final
    const io = 1 - smooth(p / 0.07);
    sp.intro.style.opacity = io.toFixed(3);
    sp.intro.style.transform = `translate3d(0, ${(-p * 600).toFixed(1)}px, 0)`;
    sp.intro.style.visibility = io < 0.01 ? 'hidden' : 'visible';
    const fin = p > 0.9;
    if (fin !== sp.finaleOn) { sp.finaleOn = fin; sp.finale.classList.toggle('is-on', fin); }
  }

  let running = false, raf = 0, last = 0, time = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000 || 0, 0.05);
    last = now; time += dt;

    let active = null, bestArea = 0, fade = 0;
    sports.forEach((sp, idx) => {
      const r = sp.sec.getBoundingClientRect();
      const area = Math.min(r.bottom, H) - Math.max(r.top, 0);
      sp.target = progressOf(sp);
      sp.p += (sp.target - sp.p) * Math.min(1, dt * 9);
      if (Math.abs(sp.target - sp.p) < 1e-4) sp.p = sp.target;
      if (area > bestArea) { bestArea = area; active = sp; }
      // fundido a negro mientras una cancha deja paso a la otra
      sp.fadeOut = idx < sports.length - 1 ? 1 - smooth((r.bottom - H * 0.5) / (H * 0.5)) : 0;
      sp.fadeIn = idx > 0 ? smooth(r.top / (H * 0.5)) : 0;
    });
    if (!active) return;
    fade = Math.max(active.fadeOut, active.fadeIn);
    fadeEl.style.opacity = fade.toFixed(3);
    update(active, dt, time);
    renderer.render(active.scene, camera);
  }

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { const sp = sports.find((s) => s.sec === e.target); if (sp) sp.visible = e.isIntersecting; });
    const any = sports.some((s) => s.visible);
    canvas.classList.toggle('is-on', any);
    fadeEl.classList.toggle('is-on', any);
    if (any && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!any && running) { running = false; cancelAnimationFrame(raf); }
  });
  sports.forEach((sp) => io.observe(sp.sec));
}
