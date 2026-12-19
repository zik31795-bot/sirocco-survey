// render.js — pseudo-3D chase view on Canvas 2D: gradient sky, mesa
// silhouettes, a projected dune mesh, salt-flat runway, oasis pools, ruins,
// glowing survey rings and the brass-and-canvas survey plane, all drawn
// procedurally. No images, no fonts, no libraries.

import { MESAS, POOLS, RUNWAY, RUINS, clamp, hash2, lerp, onRunway, terrainHeight } from "./world.js";

export const VIEW = { w: 1280, h: 720, focal: 640, cx: 640, cy: 322 };

const PALETTES = {
  dawn: {
    skyTop: [92, 141, 196], skyMid: [232, 176, 122], horizon: [255, 219, 160],
    sun: [255, 236, 190], sunBearing: 118, sunElev: 0.16, haze: [238, 207, 163],
    ridgeFar: [176, 128, 104], ridgeNear: [146, 96, 74], light: 1.0, stars: 0,
    sandLow: [233, 211, 164], sand: [222, 168, 96], sandDark: [183, 116, 63],
    rock: [150, 92, 62], mesaTop: [168, 104, 70], pool: [64, 178, 178],
  },
  golden: {
    skyTop: [66, 118, 178], skyMid: [217, 138, 78], horizon: [255, 194, 125],
    sun: [255, 224, 168], sunBearing: 252, sunElev: 0.13, haze: [232, 183, 132],
    ridgeFar: [164, 108, 86], ridgeNear: [132, 80, 60], light: 0.96, stars: 0,
    sandLow: [228, 198, 148], sand: [214, 152, 84], sandDark: [170, 102, 54],
    rock: [140, 82, 54], mesaTop: [156, 92, 60], pool: [52, 164, 170],
  },
  dusk: {
    skyTop: [18, 26, 58], skyMid: [74, 53, 96], horizon: [201, 106, 74],
    sun: [255, 176, 120], sunBearing: 268, sunElev: 0.045, haze: [96, 70, 88],
    ridgeFar: [62, 48, 74], ridgeNear: [46, 36, 58], light: 0.52, stars: 1,
    sandLow: [128, 104, 92], sand: [118, 84, 66], sandDark: [88, 60, 50],
    rock: [76, 52, 48], mesaTop: [92, 62, 54], pool: [36, 104, 122],
  },
};
export const paletteOf = (name) => PALETTES[name] || PALETTES.dawn;
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

// Camera basis from the plane's heading/pitch/roll (smoothed in main.js).
export function makeCamera(s) {
  const H = s.heading, P = s.pitch * 0.62, R = s.roll * 0.58;
  const f = [Math.sin(H) * Math.cos(P), Math.sin(P), Math.cos(H) * Math.cos(P)];
  const r0 = [Math.cos(H), 0, -Math.sin(H)];
  const u0 = [f[1] * r0[2] - f[2] * r0[1], f[2] * r0[0] - f[0] * r0[2], f[0] * r0[1] - f[1] * r0[0]];
  const ul = Math.hypot(...u0) || 1; u0[0] /= ul; u0[1] /= ul; u0[2] /= ul;
  const r = r0.map((v, i) => v * Math.cos(R) + u0[i] * Math.sin(R));
  const u = u0.map((v, i) => v * Math.cos(R) - r0[i] * Math.sin(R));
  const lift = 8.5 + (s.camLift || 0);
  const cam = [
    s.x - f[0] * 47 + u0[0] * lift,
    s.alt - f[1] * 47 + u0[1] * lift,
    s.z - f[2] * 47 + u0[2] * lift,
  ];
  const project = (x, y, z) => {
    const dx = x - cam[0], dy = y - cam[1], dz = z - cam[2];
    const depth = dx * f[0] + dy * f[1] + dz * f[2];
    if (depth < 2) return null;
    const right = dx * r[0] + dy * r[1] + dz * r[2];
    const up = dx * u[0] + dy * u[1] + dz * u[2];
    return {
      x: VIEW.cx + right / depth * VIEW.focal,
      y: VIEW.cy - up / depth * VIEW.focal,
      depth, scale: VIEW.focal / depth,
    };
  };
  return { project, cam, f, r, u };
}

export function drawScene(ctx, G, t) {
  const s = G.s, pal = paletteOf(s.sortie.palette);
  const cam = makeCamera(s);
  G.cam = cam;
  ctx.save();
  if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 16 * s.shake, (Math.random() - 0.5) * 12 * s.shake);
  drawSky(ctx, s, pal, t);
  drawRidges(ctx, s, pal);
  drawTerrain(ctx, s, pal, cam);
  drawPools(ctx, pal, cam, t);
  drawRunway(ctx, s, pal, cam, t);
  drawCamp(ctx, pal, cam);
  drawRuins(ctx, pal, cam);
  drawRings(ctx, s, pal, cam, t);
  drawClouds(ctx, s, pal, cam);
  drawParticles(ctx, G, cam);
  drawPlaneShadow(ctx, s, cam);
  drawPlane(ctx, G, cam, t);
  ctx.restore();
}

function drawSky(ctx, s, pal, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, css(pal.skyTop));
  g.addColorStop(0.42, css(pal.skyMid));
  g.addColorStop(0.62, css(pal.horizon));
  g.addColorStop(1, css(pal.haze));
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const headingDeg = ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
  if (pal.stars) {
    ctx.fillStyle = "rgba(255,255,240,0.85)";
    for (let i = 0; i < 150; i++) {
      const az = hash2(i, 7) * 360;
      let d = ((az - headingDeg + 540) % 360) - 180;
      if (Math.abs(d) > 55) continue;
      const x = VIEW.cx + Math.tan(d * Math.PI / 180) * VIEW.focal;
      const y = hash2(i, 13) * 300 + Math.sin(s.pitch) * 120;
      const tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
      ctx.globalAlpha = 0.35 + 0.6 * tw;
      ctx.fillRect(x, y, hash2(i, 3) > 0.9 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  // Sun disc + glow, fixed bearing so turns swing it across the sky.
  let d = ((pal.sunBearing - headingDeg + 540) % 360) - 180;
  if (Math.abs(d) < 70) {
    const x = VIEW.cx + Math.tan(d * Math.PI / 180) * VIEW.focal;
    const y = VIEW.cy - Math.tan(pal.sunElev - s.pitch * 0.62) * VIEW.focal;
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 190);
    glow.addColorStop(0, css(pal.sun, 0.95));
    glow.addColorStop(0.18, css(pal.sun, 0.45));
    glow.addColorStop(1, css(pal.sun, 0));
    ctx.fillStyle = glow; ctx.fillRect(x - 200, y - 200, 400, 400);
    ctx.fillStyle = css(pal.sun);
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRidges(ctx, s, pal) {
  const horizonY = VIEW.cy + Math.tan(s.pitch * 0.62) * VIEW.focal;
  for (const [color, amp, seed, lift] of [
    [pal.ridgeFar, 74, 3.1, 6], [pal.ridgeNear, 46, 7.7, 2],
  ]) {
    ctx.fillStyle = css(color, 0.9);
    ctx.beginPath(); ctx.moveTo(-20, horizonY + 30);
    for (let x = -20; x <= VIEW.w + 20; x += 26) {
      const ang = s.heading + Math.atan2(x - VIEW.cx, VIEW.focal);
      const h = amp * (0.45 + 0.55 * Math.abs(Math.sin(ang * 3 + seed)) *
        (0.6 + 0.4 * Math.sin(ang * 7.3 + seed * 2)));
      // Flat mesa tops: quantise the silhouette a little.
      ctx.lineTo(x, horizonY - Math.round(h / 9) * 9 - lift);
    }
    ctx.lineTo(VIEW.w + 20, horizonY + 30); ctx.closePath(); ctx.fill();
  }
}

// One projected ground mesh; drawn coarse-and-far, then fine-and-near.
function groundMesh(ctx, s, pal, cam, extent, step) {
  const n = Math.round(extent * 2 / step);
  const cx = Math.round(s.x / step) * step, cz = Math.round(s.z / step) * step;
  const pts = [], hts = [];
  for (let j = 0; j <= n; j++) {
    pts.push([]); hts.push([]);
    for (let i = 0; i <= n; i++) {
      const x = cx + (i - n / 2) * step, z = cz + (j - n / 2) * step;
      const h = terrainHeight(x, z);
      hts[j].push(h); pts[j].push(cam.project(x, h, z));
    }
  }
  const quads = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
    if (!a || !b || !c || !d) continue;
    const depth = (a.depth + c.depth) / 2;
    if (depth > 3400) continue;
    quads.push({ a, b, c, d, depth, h: (hts[j][i] + hts[j + 1][i + 1]) / 2,
      slope: hts[j][i + 1] - hts[j][i], gx: cx + (i - n / 2) * step, gz: cz + (j - n / 2) * step });
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const q of quads) {
    let col = q.h < 16 ? mix(pal.sandLow, pal.sand, clamp(q.h / 16, 0, 1))
      : q.h < 60 ? mix(pal.sand, pal.sandDark, (q.h - 16) / 44)
      : mix(pal.mesaTop, pal.rock, clamp((q.h - 60) / 110, 0, 1));
    col = shade(col, clamp(1 - q.slope * 0.016, 0.72, 1.14));
    if (hash2(q.gx * 0.13, q.gz * 0.13) > 0.945 && q.h < 55) col = shade(col, 1.22); // glass glint
    if (onRunway(q.gx, q.gz, 30)) col = mix(col, pal.sandLow, 0.55);                 // salt pan
    col = mix(col, pal.haze, clamp((q.depth - 700) / 2400, 0, 0.82));
    ctx.fillStyle = css(col);
    ctx.beginPath();
    ctx.moveTo(q.a.x, q.a.y); ctx.lineTo(q.b.x, q.b.y);
    ctx.lineTo(q.c.x, q.c.y); ctx.lineTo(q.d.x, q.d.y);
    ctx.closePath(); ctx.fill();
  }
}
function drawTerrain(ctx, s, pal, cam) {
  groundMesh(ctx, s, pal, cam, 1650, 66);
  groundMesh(ctx, s, pal, cam, 330, 22);
}

function poly(ctx, points, fill) {
  if (points.some((p) => !p)) return false;
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath(); ctx.fill(); return true;
}

function drawPools(ctx, pal, cam, t) {
  for (const [x, z, r] of POOLS) {
    const cy = terrainHeight(x, z) + 0.7;
    const ring = [];
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      ring.push(cam.project(x + Math.cos(a) * r, cy, z + Math.sin(a) * r * 0.78));
    }
    if (ring.some((p) => !p) || ring[0].depth > 3000) continue;
    poly(ctx, ring, css(mix(pal.pool, pal.haze, clamp(ring[0].depth / 2600, 0, 0.7)), 0.92));
    const c = cam.project(x, cy + 0.4, z);
    if (c) { // sun sparkle on the water
      ctx.strokeStyle = `rgba(255,255,235,${0.35 + 0.3 * Math.sin(t * 2.4 + x)})`;
      ctx.lineWidth = Math.max(1, c.scale * 1.6);
      ctx.beginPath();
      ctx.moveTo(c.x - r * c.scale * 0.4, c.y);
      ctx.lineTo(c.x + r * c.scale * 0.35, c.y - r * c.scale * 0.05);
      ctx.stroke();
    }
  }
}

function drawRunway(ctx, s, pal, cam, t) {
  const hw = RUNWAY.halfWidth;
  const stripCol = css(mix([96, 88, 82], pal.haze, 0.25));
  for (let z = RUNWAY.z0; z < RUNWAY.z1; z += 45) {
    poly(ctx, [
      cam.project(-hw, 0.25, z), cam.project(hw, 0.25, z),
      cam.project(hw, 0.25, z + 45), cam.project(-hw, 0.25, z + 45),
    ], stripCol);
  }
  // Edge lines, centreline dashes, threshold piano keys.
  ctx.lineCap = "round";
  const line = (pts, color, widthM) => {
    const p = pts.filter(Boolean);
    if (p.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, widthM * p[0].scale);
    ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
    ctx.stroke();
  };
  const seg = (x, z0, z1) => [cam.project(x, 0.45, z0), cam.project(x, 0.45, z1)];
  line(seg(-hw + 1.2, RUNWAY.z0, RUNWAY.z1), "rgba(245,240,225,0.9)", 0.7);
  line(seg(hw - 1.2, RUNWAY.z0, RUNWAY.z1), "rgba(245,240,225,0.9)", 0.7);
  for (let z = RUNWAY.z0 + 26; z < RUNWAY.z1 - 20; z += 52)
    line(seg(0, z, z + 26), "rgba(250,246,230,0.95)", 1.1);
  for (let i = -3; i <= 3; i++)
    if (i !== 0) line(seg(i * 4.4, RUNWAY.z0 + 6, RUNWAY.z0 + 38), "rgba(250,246,230,0.95)", 2.0);
  // Edge lamps — the strip glows for the dusk sortie.
  const lampR = s.sortie.palette === "dusk" ? 2.2 : 1.05;
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 60) {
    for (const x of [-hw - 3, hw + 3]) {
      const p = cam.project(x, 1.2, z);
      if (!p || p.depth > 2600) continue;
      const r = clamp(lampR * p.scale, 1.2, 7);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
      glow.addColorStop(0, "rgba(255,214,140,0.95)");
      glow.addColorStop(1, "rgba(255,214,140,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffe9bb";
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
  // PAPI glidepath lights beside the threshold.
  const glide = Math.atan2(Math.max(0, s.alt), Math.max(60, RUNWAY.z0 - s.z)) * 180 / Math.PI;
  for (let i = 0; i < 4; i++) {
    const p = cam.project(-hw - 10 - i * 5, 1.4, RUNWAY.z0 + 90);
    if (!p) continue;
    ctx.fillStyle = glide > 3.4 - i * 0.35 ? "#ff5a4a" : "#ffffff";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(1.5 * p.scale, 1.4, 6), 0, Math.PI * 2); ctx.fill();
  }
  // Windsock, streaming with the sortie wind.
  const base = cam.project(hw + 26, 0, RUNWAY.z0 + 70);
  const top = cam.project(hw + 26, 11, RUNWAY.z0 + 70);
  if (base && top) {
    ctx.strokeStyle = "rgba(60,48,40,0.9)"; ctx.lineWidth = Math.max(1, 0.35 * base.scale);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const wl = Math.hypot(s.windX, s.windZ);
    const tip = cam.project(hw + 26 + s.windX * 1.1, 10.2 + Math.sin(t * 5) * 0.4,
      RUNWAY.z0 + 70 + s.windZ * 1.1);
    if (tip) {
      ctx.strokeStyle = "#e8641e"; ctx.lineWidth = Math.max(1.4, 1.1 * base.scale);
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
      ctx.fillStyle = "rgba(255,240,220,0.95)";
      ctx.font = `600 ${clamp(11 * base.scale, 0, 15)}px Georgia, serif`;
      if (base.scale > 0.35) ctx.fillText(`wind ${Math.round(wl * 1.94)} kt`, top.x + 8, top.y - 6);
    }
  }
}

// A projected box: survey camp tents, crates, ruin pylons.
function drawBox(ctx, cam, x, z, w, d, h, colors, yaw = 0) {
  const gy = terrainHeight(x, z);
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  const corner = (lx, lz, y) => cam.project(x + lx * c - lz * sn, gy + y, z + lx * sn + lz * c);
  const b = [corner(-w, -d, 0), corner(w, -d, 0), corner(w, d, 0), corner(-w, d, 0)];
  const tp = [corner(-w, -d, h), corner(w, -d, h), corner(w, d, h), corner(-w, d, h)];
  if ([...b, ...tp].some((p) => !p) || b[0].depth > 2800) return;
  poly(ctx, [b[0], b[1], tp[1], tp[0]], colors[0]);
  poly(ctx, [b[1], b[2], tp[2], tp[1]], colors[1]);
  poly(ctx, [b[2], b[3], tp[3], tp[2]], colors[0]);
  poly(ctx, [b[3], b[0], tp[0], tp[3]], colors[1]);
  poly(ctx, tp, colors[2]);
}
function drawCamp(ctx, pal, cam) {
  const tent = [css(shade([196, 164, 110], pal.light)), css(shade([168, 136, 88], pal.light)),
    css(shade([214, 186, 130], pal.light))];
  drawBox(ctx, cam, 92, -30, 13, 9, 7, tent, 0.2);
  drawBox(ctx, cam, 112, 70, 10, 8, 6, tent, -0.15);
  drawBox(ctx, cam, -86, 90, 11, 8, 6.5, tent, 0.1);
  const crate = [css(shade([128, 92, 58], pal.light)), css(shade([104, 72, 44], pal.light)),
    css(shade([148, 110, 72], pal.light))];
  drawBox(ctx, cam, 46, -120, 4, 4, 4, crate); drawBox(ctx, cam, 54, -112, 3, 3, 3, crate);
  drawBox(ctx, cam, -44, -140, 4, 4, 4, crate);
  // Fuel drums with a teal band.
  for (const [x, z] of [[52, -70], [58, -62], [-52, -90]]) {
    const p = cam.project(x, terrainHeight(x, z) + 1.6, z);
    if (!p) continue;
    ctx.fillStyle = css(shade([70, 120, 124], pal.light));
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 1.15 * p.scale, 1.8 * p.scale, 0, 0, Math.PI * 2); ctx.fill();
  }
}
function drawRuins(ctx, pal, cam) {
  const stone = [css(shade([176, 140, 104], pal.light)), css(shade([146, 112, 80], pal.light)),
    css(shade([196, 162, 122], pal.light))];
  for (const [x, z, h] of RUINS) {
    drawBox(ctx, cam, x, z, 5.5, 5.5, h, stone, hash2(x, z) * 0.8);
    drawBox(ctx, cam, x + 14, z + 8, 7, 4, 3.5, stone, 0.6); // fallen block
  }
}

function drawRings(ctx, s, pal, cam, t) {
  // Far rings first so the target hoop draws on top.
  const ordered = [...s.rings].sort((a, b) =>
    Math.hypot(b.x - s.x, b.z - s.z) - Math.hypot(a.x - s.x, a.z - s.z));
  for (const ring of ordered) {
    const isNext = ring.index === s.nextRing;
    const centre = cam.project(ring.x, ring.alt, ring.z);
    if (!centre || centre.depth > 4200) continue;
    // Hoop basis: right vector perpendicular to the course normal.
    const rx = ring.nz, rz = -ring.nx;
    const pts = [];
    for (let i = 0; i <= 42; i++) {
      const a = i / 42 * Math.PI * 2;
      pts.push(cam.project(
        ring.x + Math.cos(a) * ring.radius * rx,
        ring.alt + Math.sin(a) * ring.radius,
        ring.z + Math.cos(a) * ring.radius * rz));
    }
    if (pts.some((p) => !p)) continue;
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(t * 5) : 1;
    const color = ring.passed ? "rgba(110,230,160,0.5)"
      : isNext ? `rgba(255,${190 + Math.round(40 * pulse)},70,${0.95 * pulse})`
      : "rgba(150,220,235,0.55)";
    // Light pillar from hoop to ground for the target ring.
    if (isNext) {
      const foot = cam.project(ring.x, terrainHeight(ring.x, ring.z), ring.z);
      if (foot) {
        const g = ctx.createLinearGradient(centre.x, centre.y, foot.x, foot.y);
        g.addColorStop(0, "rgba(255,205,90,0.30)"); g.addColorStop(1, "rgba(255,205,90,0)");
        ctx.fillStyle = g;
        const wTop = ring.radius * centre.scale * 0.8, wBot = ring.radius * foot.scale * 0.35;
        ctx.beginPath();
        ctx.moveTo(centre.x - wTop, centre.y); ctx.lineTo(centre.x + wTop, centre.y);
        ctx.lineTo(foot.x + wBot, foot.y); ctx.lineTo(foot.x - wBot, foot.y);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.lineCap = "round";
    for (const [width, alpha] of [[11, 0.20], [5.2, 0.55], [2.4, 1]]) {
      ctx.strokeStyle = color; ctx.globalAlpha = alpha;
      ctx.lineWidth = clamp(width * centre.scale, 1.2, isNext ? 15 : 8);
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Survey pennants around the hoop + its number at the crown.
    if (centre.scale > 0.16) {
      for (let i = 0; i < 8; i++) {
        const p = pts[Math.floor(i * 42 / 8)];
        ctx.fillStyle = isNext ? "#ffdf8a" : "rgba(190,235,245,0.8)";
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(2.6 * centre.scale, 1.4, 6), 0, Math.PI * 2); ctx.fill();
      }
      const crown = pts[10]; // near the top of the hoop
      ctx.font = `700 ${clamp(30 * centre.scale, 11, 34)}px Georgia, serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(40,26,16,0.75)";
      ctx.fillText(String(ring.index + 1), crown.x + 1.5, crown.y - 8 + 1.5);
      ctx.fillStyle = isNext ? "#ffe9a8" : "rgba(220,245,250,0.9)";
      ctx.fillText(String(ring.index + 1), crown.x, crown.y - 8);
      ctx.textAlign = "left";
    }
    if (isNext) ring.screen = centre;
  }
}

function drawClouds(ctx, s, pal, cam) {
  const cell = 780;
  const gx = Math.round(s.x / cell), gz = Math.round(s.z / cell);
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    const h1 = hash2(gx + i, gz + j);
    if (h1 < 0.42) continue;
    const x = (gx + i + h1) * cell, z = (gz + j + hash2(i, j * 3)) * cell;
    const y = 400 + hash2(i * 5, j) * 170;
    const p = cam.project(x, y, z);
    if (!p || p.depth > 4200) continue;
    const w = 190 * p.scale, hh = 34 * p.scale;
    ctx.fillStyle = css(mix([255, 244, 228], pal.haze, pal.stars ? 0.75 : 0.25), 0.5);
    for (const [ox, oy, s2] of [[0, 0, 1], [-0.45, 0.18, 0.7], [0.45, 0.14, 0.75], [0.1, -0.3, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * hh, w * 0.42 * s2, hh * s2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, G, cam) {
  for (const p of G.particles) {
    const pr = cam.project(p.x, p.y, p.z);
    if (!pr) continue;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * (p.alpha ?? 0.8);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, clamp(p.size * pr.scale * 0.5, 0.8, 11), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlaneShadow(ctx, s, cam) {
  const gy = terrainHeight(s.x, s.z);
  const p = cam.project(s.x + 6, gy + 0.5, s.z + 4);
  if (!p) return;
  const agl = Math.max(0, s.alt - gy);
  ctx.fillStyle = `rgba(50,30,18,${clamp(0.42 - agl * 0.0011, 0.05, 0.42)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, clamp(15 * p.scale, 4, 120), clamp(4.2 * p.scale, 1.5, 34),
    -s.roll * 0.4, 0, Math.PI * 2);
  ctx.fill();
}

// The survey plane, seen from behind and above: cream canvas wings with teal
// survey stripes and a brass sun emblem, brass fuselage, red scarf streaming.
function drawPlane(ctx, G, cam, t) {
  const s = G.s;
  const pos = cam.project(s.x, s.alt, s.z);
  if (!pos) return;
  const u = clamp(pos.scale, 6, 22) / 13.6;      // sprite unit
  const crashed = G.mode === "defeat" && s.shake >= 0;
  ctx.save();
  ctx.translate(pos.x, pos.y - s.pitch * 46 * u);
  ctx.rotate(s.roll * 0.82 + (G.crashedPose ? 0.5 : 0));
  ctx.scale(u, u * (1 - Math.abs(s.pitch) * 0.16));
  const wing = (y, half, thick, top) => {
    const grad = ctx.createLinearGradient(-half, y, half, y);
    grad.addColorStop(0, top ? "#e9d9ae" : "#dcc794");
    grad.addColorStop(0.5, top ? "#f7ecc8" : "#eeddab");
    grad.addColorStop(1, top ? "#e2cf9e" : "#d2ba80");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-half, y + thick * 0.4);
    ctx.quadraticCurveTo(-half * 0.55, y - thick, 0, y - thick * 0.55);
    ctx.quadraticCurveTo(half * 0.55, y - thick, half, y + thick * 0.4);
    ctx.quadraticCurveTo(half * 0.5, y + thick * 0.9, 0, y + thick * 0.7);
    ctx.quadraticCurveTo(-half * 0.5, y + thick * 0.9, -half, y + thick * 0.4);
    ctx.fill();
    ctx.strokeStyle = "rgba(122,90,52,0.55)"; ctx.lineWidth = 1.6; ctx.stroke();
    // Canvas ribs + teal survey stripes near the tips.
    ctx.strokeStyle = "rgba(150,118,70,0.35)"; ctx.lineWidth = 1.1;
    for (let i = -7; i <= 7; i++) {
      if (!i) continue;
      ctx.beginPath();
      ctx.moveTo(i * half / 7.6, y - thick * 0.72);
      ctx.lineTo(i * half / 7.6, y + thick * 0.55);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(31,122,128,0.9)";
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * half * 0.8, y);
      ctx.rotate(side * 0.06);
      ctx.fillRect(-half * 0.055, -thick * 0.8, half * 0.11, thick * 1.55);
      ctx.restore();
      // Brass sun emblem.
      ctx.fillStyle = "#c9962e";
      ctx.beginPath(); ctx.arc(side * half * 0.58, y, thick * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f3d27a";
      ctx.beginPath(); ctx.arc(side * half * 0.58, y, thick * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(31,122,128,0.9)";
    }
  };
  // Propeller blur disc, glimpsed ahead of the nose.
  ctx.save();
  ctx.translate(0, -34);
  ctx.fillStyle = "rgba(70,52,38,0.20)";
  ctx.beginPath(); ctx.ellipse(0, 0, 92, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(90,64,40,0.5)"; ctx.lineWidth = 3;
  for (let i = 0; i < 2; i++) {
    const a = s.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -88, Math.sin(a) * -15);
    ctx.lineTo(Math.cos(a) * 88, Math.sin(a) * 15);
    ctx.stroke();
  }
  ctx.restore();
  wing(-58, 158, 15, true);                        // upper wing
  // Interplane struts.
  ctx.strokeStyle = "rgba(96,68,40,0.85)"; ctx.lineWidth = 3;
  for (const sx of [-118, -64, 64, 118]) {
    ctx.beginPath(); ctx.moveTo(sx, -52); ctx.lineTo(sx * 1.06, 6); ctx.stroke();
  }
  wing(12, 186, 18, false);                        // lower wing, widest
  // Fuselage: brass spine tapering to the tail.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, "#8a5a24"); body.addColorStop(0.42, "#d9a84e");
  body.addColorStop(0.58, "#eec26a"); body.addColorStop(1, "#7c4f1e");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -52);
  ctx.quadraticCurveTo(27, -44, 25, -6);
  ctx.quadraticCurveTo(22, 34, 9, 74);
  ctx.quadraticCurveTo(0, 84, -9, 74);
  ctx.quadraticCurveTo(-22, 34, -25, -6);
  ctx.quadraticCurveTo(-27, -44, 0, -52);
  ctx.fill();
  ctx.strokeStyle = "rgba(90,58,20,0.6)"; ctx.lineWidth = 1.6; ctx.stroke();
  // Rivet seams + teal cheatline.
  ctx.strokeStyle = "rgba(31,110,118,0.85)"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-23, 16); ctx.quadraticCurveTo(0, 24, 23, 16); ctx.stroke();
  ctx.fillStyle = "rgba(70,44,16,0.7)";
  for (let i = 0; i < 7; i++) {
    ctx.beginPath(); ctx.arc(-14 + i * 4.6, -34 + Math.abs(i - 3) * 1.6, 1.3, 0, Math.PI * 2); ctx.fill();
  }
  // Cockpit, lit instrument coaming, pilot and streaming scarf.
  ctx.fillStyle = "#3a2a1c";
  ctx.beginPath(); ctx.ellipse(0, -16, 17, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#9fd4dd";
  ctx.beginPath(); ctx.ellipse(0, -30, 13, 8, 0, Math.PI, Math.PI * 2); ctx.fill();
  for (let i = -2; i <= 2; i++) {                  // glowing dials
    ctx.fillStyle = i === 0 ? "#ffd76a" : "#aef0c8";
    ctx.beginPath(); ctx.arc(i * 6.4, -6, 2.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#6b4a2f";                      // leather helmet
  ctx.beginPath(); ctx.arc(0, -18, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8b98d";
  ctx.beginPath(); ctx.arc(0, -14.5, 6.4, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = "#c93a2e"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(4, -12);
  const flap = Math.sin(t * 11) * 5, flap2 = Math.cos(t * 9.3) * 7;
  ctx.quadraticCurveTo(16 + flap, 2, 12 + flap2, 22);
  ctx.quadraticCurveTo(9 + flap, 34, 16 + flap2, 46);
  ctx.stroke();
  // Tailplane + fin with survey stripes (nearest the camera).
  ctx.fillStyle = "#eeddab";
  ctx.beginPath();
  ctx.moveTo(-74, 66); ctx.quadraticCurveTo(0, 52, 74, 66);
  ctx.quadraticCurveTo(40, 82, 0, 80); ctx.quadraticCurveTo(-40, 82, -74, 66);
  ctx.fill(); ctx.strokeStyle = "rgba(122,90,52,0.55)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = "#1f7a80";
  ctx.fillRect(-74, 62, 16, 13); ctx.fillRect(58, 62, 16, 13);
  ctx.fillStyle = "#d9a84e";
  ctx.beginPath();
  ctx.moveTo(-4, 84); ctx.quadraticCurveTo(-7, 40, 0, 30);
  ctx.quadraticCurveTo(7, 40, 4, 84); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c93a2e"; ctx.fillRect(-4.5, 44, 9, 7);
  // Landing gear.
  ctx.strokeStyle = "rgba(70,50,32,0.9)"; ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 16, 26); ctx.lineTo(side * 44, 52); ctx.stroke();
    ctx.fillStyle = "#2c2119";
    ctx.beginPath(); ctx.ellipse(side * 47, 56, 9, 13, side * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c9962e";
    ctx.beginPath(); ctx.arc(side * 47, 56, 3.6, 0, Math.PI * 2); ctx.fill();
  }
  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = (t % 1.1) < 0.12;
  const lamp = (x, y, color, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
    g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
  };
  lamp(-186, 14, "rgba(255,70,55,0.9)", 5);
  lamp(186, 14, "rgba(70,255,140,0.9)", 5);
  if (blink) lamp(0, 84, "rgba(255,255,255,0.95)", 4.5);
  ctx.restore();
  G.planeScreen = pos;
}
