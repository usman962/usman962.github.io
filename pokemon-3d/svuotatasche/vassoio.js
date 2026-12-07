// Generatore parametrico dei vassoi (porting di genera.py su manifold-3d WASM).
// Le misure del vassoio cambiano, pareti, fondo e intarsi restano dello spessore stampabile.
export const BASE = {
  mini: { nome: "Mini tonda", L: 120, WD: 120, H: 18, W: 3.2, F: 2.4, RF: 3,
    ear: { s: 0.72, phi: 50, theta: 58, inset: 5 }, face: { s: 0.62, cx: 0, cy: -4 }, face_fn: "pikachu", face_mode: "rilievo" },
  classica_rilievo: { nome: "Classica in rilievo", L: 180, WD: 88, H: 22, W: 4, F: 3, RF: 4,
    ear: { s: 1, phi: 58, theta: 48, inset: 7 }, face: { s: 1, cx: 0, cy: 0 }, face_fn: "pikachu", face_mode: "rilievo" },
  classica: { nome: "Classica intarsiata", L: 180, WD: 88, H: 22, W: 4, F: 3, RF: 4,
    ear: { s: 1, phi: 58, theta: 48, inset: 7 }, face: { s: 1, cx: 0, cy: 0 }, face_fn: "pikachu", face_mode: "intarsio" },
  deluxe: { nome: "Deluxe con coda", L: 160, WD: 92, H: 24, W: 4, F: 3, RF: 4,
    ear: { s: 1, phi: 60, theta: 50, inset: 7 }, face: { s: 0.72, cx: -24, cy: -1 }, face_fn: "pikachu", face_mode: "intarsio",
    divider: { x: 33, t: 3.2, drop: 5 }, tail: { s: 0.85, x_in: 4, y: -6, theta: 22, h: 7 } },
  pokeball: { nome: "Poké Ball", L: 130, WD: 130, H: 20, W: 3.6, F: 3, RF: 4, body: "split_pokeball", inlay: "F",
    face: { s: 1, cx: 0, cy: 0 }, face_fn: "pokeball", face_mode: "intarsio" },
  eevee: { nome: "Eevee", L: 150, WD: 100, H: 22, W: 4, F: 3, RF: 4, body: "nocciola",
    ear: { s: 1, ln: 1.35, phi: 52, theta: 62, inset: 7, col: "nocciola", tip: "cioccolato", tipf: 0.78 },
    face: { s: 1, cx: 0, cy: -2 }, face_fn: "eevee", face_mode: "intarsio" },
  snorlax: { nome: "Snorlax", L: 170, WD: 110, H: 22, W: 4, F: 3, RF: 4, body: "verde_acqua",
    ear: { s: 0.78, ln: 0.9, phi: 60, theta: 70, inset: 6, col: "verde_acqua", tip: null },
    face: { s: 1, cx: 0, cy: -4 }, face_fn: "snorlax", face_mode: "intarsio" },
};
const INLAY = 1.2, RELIEF = 1.0, M = 72;
const rad = (d) => (d * Math.PI) / 180;

// Parametri per le misure scelte: i dettagli seguono l'impronta, gli spessori no.
export function params(id, L, WD, H) {
  const b = BASE[id];
  L = +L || b.L; WD = +WD || b.WD; H = +H || b.H;
  if (WD > L) WD = L;
  const rx = L / b.L, ry = WD / b.WD, k = Math.sqrt(rx * ry), kf = Math.min(rx, ry);
  const p = structuredClone(b);
  Object.assign(p, { L, WD, H });
  if (p.ear) p.ear.s *= k;
  if (p.face) p.face = { s: b.face.s * kf, cx: b.face.cx * rx, cy: b.face.cy * ry };
  if (p.divider) p.divider.x *= rx;
  if (p.tail) { p.tail.s *= k; p.tail.x_in *= k; p.tail.y *= ry; }
  return p;
}

export function buildTray(wasm, p) {
  const { Manifold, CrossSection, Mesh } = wasm;
  const { L, WD, H, W, F, RF } = p;
  const R0 = WD / 2, A = L / 2 - R0;

  const stadium = (d) => {
    const r = R0 + d, pts = [];
    for (const [c, t0] of [[A, -Math.PI / 2], [-A, Math.PI / 2]])
      for (let i = 0; i <= M; i++) { const t = t0 + (Math.PI * i) / M; pts.push([c + r * Math.cos(t), r * Math.sin(t)]); }
    return pts;
  };
  const loft = (profile) => {
    const n = 2 * M + 2, verts = [], tris = [];
    for (const [d, z] of profile) for (const [x, y] of stadium(d)) verts.push(x, y, z);
    const k = profile.length;
    for (let j = 0; j < k - 1; j++)
      for (let i = 0; i < n; i++) {
        const a = j * n + i, b = j * n + ((i + 1) % n);
        tris.push(a, b, b + n, a, b + n, a + n);
      }
    const cb = verts.length / 3; verts.push(0, 0, profile[0][1]);
    const ct = cb + 1; verts.push(0, 0, profile[k - 1][1]);
    const top = (k - 1) * n;
    for (let i = 0; i < n; i++) { tris.push(cb, (i + 1) % n, i); tris.push(ct, top + i, top + ((i + 1) % n)); }
    const m = new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) }));
    if (m.status() !== "NoError" || !(m.volume() > 0)) throw new Error("loft non valido: " + m.status());
    return m;
  };
  const arc = (cd, cz, r, a0, a1, n = 12) => {
    const o = [];
    for (let i = 0; i <= n; i++) { const a = rad(a0 + ((a1 - a0) * i) / n); o.push([cd + r * Math.cos(a), cz + r * Math.sin(a)]); }
    return o;
  };
  const dedup = (pts) => { const o = [pts[0]]; for (const q of pts.slice(1)) if (q[1] - o[o.length - 1][1] > 1e-6) o.push(q); return o; };

  let outer = [];
  for (let t = 0; t <= 90; t += 10) outer.push([-1.2 + 1.2 * Math.sin(rad(t)), 1.2 - 1.2 * Math.cos(rad(t))]);
  outer = dedup(outer.concat(arc(-W / 2, H - W / 2, W / 2, 0, 90, 10)));
  let cav = arc(-W - RF, F + RF, RF, 270, 360, 10).concat(arc(-W / 2, H - W / 2, W / 2, 180, 100, 8));
  cav = dedup(cav.concat([[cav[cav.length - 1][0], H + 3]]));
  const shell = loft(outer), cavity = loft(cav);
  const floorCut = Manifold.cube([600, 600, 200], true).translate([0, 0, 100]);

  const parts = {};
  const add = (col, m) => { if (!m || m.isEmpty()) return; parts[col] = parts[col] ? parts[col].add(m) : m; };
  const bodyCol = p.body || "giallo";
  let body = shell;

  // orecchie
  const e = p.ear, extra = [];
  if (e) {
    const s = e.s, ln = e.ln || 1;
    const ear0 = Manifold.hull([Manifold.sphere(1, 64).scale([16 * s, 15 * s, 18 * s]),
      Manifold.sphere(1, 48).scale([8 * s, 7 * s, 9 * s]).translate([31 * s * ln, 0, 5 * s])]);
    const tipx = (e.tipf || 0.87) * 31 * ln * s;
    const cut = Manifold.cube([300, 300, 300], true).translate([150 + tipx, 0, 0]);
    const phi = rad(e.phi);
    const bx = A + (R0 - e.inset) * Math.cos(phi), by = (R0 - e.inset) * Math.sin(phi);
    const tipc = "tip" in e ? e.tip : "nero";
    for (const side of [1, -1]) {
      const place = (m) => { m = m.rotate([0, 0, e.theta]).translate([bx, by, 0]); return side < 0 ? m.mirror([1, 0, 0]) : m; };
      if (tipc) {
        extra.push([e.col || bodyCol, place(ear0.subtract(cut)).intersect(floorCut)]);
        add(tipc, place(ear0.intersect(cut)).intersect(floorCut).subtract(cavity));
      } else extra.push([e.col || bodyCol, place(ear0).intersect(floorCut)]);
    }
  }
  for (const [c, m] of extra) {
    if (c === bodyCol) body = body.add(m); else add(c, m.subtract(shell).subtract(cavity));
  }

  // coda a fulmine
  const t = p.tail;
  if (t) {
    const ts = t.s;
    const bolt = [[0, -4], [16, -4], [12, 4], [28, 4], [24, 12], [46, 12], [46, 26], [18, 26], [22, 18], [6, 18], [10, 8], [0, 8]];
    const cs = new CrossSection([bolt.map(([x, y]) => [x * ts, y * ts])]).offset(-1.2, "Round").offset(1.2, "Round");
    const tail = Manifold.extrude(cs, t.h);
    const bw = 14 * ts + 20;
    const baseBox = Manifold.cube([bw, 100, 100], true).translate([14 * ts - bw / 2, 0, 0]);
    const placet = (m) => m.translate([-t.x_in, 0, 0]).rotate([0, 0, t.theta]).translate([A + R0, t.y, 0]);
    add("marrone", placet(tail.intersect(baseBox)).subtract(shell).subtract(cavity));
    body = body.add(placet(tail.subtract(baseBox)));
  }

  // divisorio
  const d = p.divider;
  let wall = null;
  if (d) {
    const hh = H - d.drop - d.t / 2;
    const prof = CrossSection.square([d.t, hh]).translate([-d.t / 2, 0]).add(CrossSection.circle(d.t / 2, 32).translate([0, hh]));
    wall = Manifold.extrude(prof, 300).translate([0, 0, -150]).rotate([90, 0, 0]).translate([d.x, 0, 0]);
  }
  body = body.subtract(cavity);
  if (wall) body = body.add(wall.intersect(shell));

  // faccia
  const feats = FACES[p.face_fn](p, CrossSection);
  const finals = feats.map(([c, cs], i) => {
    const later = feats.slice(i + 1).map((f) => f[1]);
    return [c, later.length ? cs.subtract(CrossSection.union(later)) : cs];
  });
  const dep = p.inlay === "F" ? F : INLAY;
  const [z0, hh] = p.face_mode === "intarsio" ? [F - dep, dep] : [F, RELIEF];
  const featM = finals.filter(([, cs]) => !cs.isEmpty()).map(([c, cs]) => [c, Manifold.extrude(cs, hh).translate([0, 0, z0])]);
  if (p.face_mode === "intarsio") for (const [, m] of featM) body = body.subtract(m);

  if (bodyCol === "split_pokeball") {
    const band = 3.5, big = 400;
    add("rosso", body.intersect(Manifold.cube([big, big, big], true).translate([0, big / 2 + band, 0])));
    add("bianco", body.intersect(Manifold.cube([big, big, big], true).translate([0, -big / 2 - band, 0])));
    add("nero", body.intersect(Manifold.cube([big, 2 * band, big], true)));
  } else add(bodyCol, body);
  for (const [c, m] of featM) add(c, m);

  // in mesh, scartando eventuali schegge di volume trascurabile
  const out = {};
  for (const [c, m] of Object.entries(parts)) {
    const comps = m.decompose().filter((x) => x.volume() > 1);
    if (!comps.length) continue;
    const mm = comps.length === 1 ? comps[0] : Manifold.compose(comps);
    const mesh = mm.getMesh();
    const np = mesh.numProp, vp = mesh.vertProperties, nv = vp.length / np;
    const pos = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) { pos[i * 3] = vp[i * np]; pos[i * 3 + 1] = vp[i * np + 1]; pos[i * 3 + 2] = vp[i * np + 2]; }
    out[c] = { pos, idx: new Uint32Array(mesh.triVerts), vol: mm.volume() };
  }
  return out;
}

// ---------- facce ----------
function tools(CS, cx = 0, cy = 0, fs = 1) {
  const circ = (x, y, r) => CS.circle(r * fs, 64).translate([cx + x * fs, cy + y * fs]);
  const ell = (x, y, rx, ry, rot = 0) => CS.circle(1, 64).scale([rx * fs, ry * fs]).rotate(rot).translate([cx + x * fs, cy + y * fs]);
  const stroke = (pts, w) => {
    const segs = [];
    for (let i = 0; i + 1 < pts.length; i++) segs.push(CS.hull([circ(...pts[i], w / 2), circ(...pts[i + 1], w / 2)]));
    return CS.union(segs);
  };
  const arcpts = (x, y, r, a0, a1, step = 10) => {
    const n = Math.max(2, Math.floor(Math.abs(a1 - a0) / step)), o = [];
    for (let i = 0; i <= n; i++) { const a = rad(a0 + ((a1 - a0) * i) / n); o.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
    return o;
  };
  const poly = (pts) => new CS([pts.map(([x, y]) => [cx + x * fs, cy + y * fs])]);
  return { circ, ell, stroke, arcpts, poly };
}
const omega = (arcpts, x, y, r) => arcpts(x - r, y, r, 180, 360).concat(arcpts(x + r, y, r, 180, 360).slice(1));

const FACES = {
  pikachu(p, CS) {
    const f = p.face, fs = f.s;
    const { circ, stroke, arcpts } = tools(CS, f.cx, f.cy, fs);
    const w = fs < 1 ? Math.max(2.4, 2.0 / fs) : 2.4;
    return [["rosso", circ(-53, -11, 10).add(circ(53, -11, 10))],
      ["nero", circ(-25, 5, 4.6).add(circ(25, 5, 4.6)).add(stroke(omega(arcpts, 0, -1, 5.5), w))]];
  },
  pokeball(p, CS) {
    const f = p.face;
    const { circ } = tools(CS, f.cx, f.cy, f.s);
    return [["nero", circ(0, 0, 19)], ["bianco", circ(0, 0, 13)], ["nero", circ(0, 0, 13).subtract(circ(0, 0, 10.5))]];
  },
  eevee(p, CS) {
    const f = p.face;
    const { circ, ell, stroke, arcpts } = tools(CS, f.cx, f.cy, f.s);
    const w = Math.max(2.2, 1.8 / f.s);
    return [["crema", ell(0, -16, 34, 13)],
      ["nero", CS.union([ell(-24, 8, 7.5, 9), ell(24, 8, 7.5, 9), ell(0, -4, 3.2, 2.2), stroke(omega(arcpts, 0, -8, 4), w)])],
      ["bianco", circ(-21.5, 11.5, 2.8).add(circ(26.5, 11.5, 2.8))]];
  },
  snorlax(p, CS) {
    const f = p.face;
    const { ell, stroke, arcpts, poly } = tools(CS, f.cx, f.cy, f.s);
    const w1 = Math.max(2.6, 2.2 / f.s), w2 = Math.max(2.8, 2.4 / f.s);
    return [["crema", ell(0, 0, 66, 38)],
      ["nero", CS.union([stroke(arcpts(-26, 22, 14, 245, 295), w1), stroke(arcpts(26, 22, 14, 245, 295), w1), stroke(arcpts(0, 18, 34, 235, 305), w2)])],
      ["bianco", poly([[-17, -10.9], [-11, -11.1], [-14, -5.5]]).add(poly([[11, -11.1], [17, -10.9], [14, -5.5]]))]];
  },
};
