// hud.js — flight instruments and screens: altitude/speed/heading HUD,
// compass tape, lit cockpit gauges, course map, title, help and settlement
// panels. Everything is canvas-drawn so screenshots show the whole game.

import { SORTIES, bearingTo, clamp, terrainHeight } from "./world.js";
import { headingDeg, targetOf } from "./flight.js";
import { VIEW } from "./render.js";

const INK = "#fff6e0", DIM = "rgba(255,240,210,0.72)", GOLD = "#ffcf6a";
const PANEL = "rgba(26,18,12,0.66)", EDGE = "rgba(255,205,120,0.55)";

function box(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.6; ctx.stroke();
}
function label(ctx, text, x, y, size = 14, color = DIM, align = "left", weight = 700) {
  ctx.font = `${weight} ${size}px Verdana, Geneva, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align;
  ctx.fillText(text, x, y); ctx.textAlign = "left";
}
const pad3 = (n) => String(Math.round(n)).padStart(3, "0");

export function drawHUD(ctx, G, t) {
  const s = G.s;
  const altFt = Math.max(0, (s.alt - terrainHeight(s.x, s.z)) * 3.281);
  const altMsl = s.alt * 3.281;
  const knots = s.speed * 1.944;
  const hdg = headingDeg(s);
  // Altitude (left) and speed (right): the two numbers a pilot lives by.
  box(ctx, 22, 20, 218, 96);
  label(ctx, "ALTITUDE", 40, 46, 15, GOLD);
  label(ctx, `${Math.round(altMsl).toLocaleString("en-US")} FT`, 40, 84, 37, INK);
  label(ctx, `${Math.round(altFt)} ft AGL · ${s.vy >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(s.vy * 196.9))} fpm`, 40, 106, 13.5);
  box(ctx, VIEW.w - 240, 20, 218, 96);
  label(ctx, "SPEED", VIEW.w - 222, 46, 15, GOLD);
  label(ctx, `${Math.round(knots)} KT`, VIEW.w - 222, 84, 37, s.stall ? "#ff7a5c" : INK);
  label(ctx, `throttle ${Math.round(s.throttle * 100)}%${s.fuel <= 0 ? " · TANKS DRY" : ""}`, VIEW.w - 222, 106, 13.5,
    s.fuel <= 0 ? "#ff7a5c" : DIM);
  // Score / rings (left), time / fuel / wind (right).
  box(ctx, 22, 128, 218, 84);
  label(ctx, "SCORE", 40, 150, 14, GOLD);
  label(ctx, s.score.toLocaleString("en-US"), 40, 180, 29, INK);
  label(ctx, `RINGS ${s.ringsHit}/${s.rings.length}${s.combo > 1 ? ` · combo ×${s.combo}` : ""}`, 40, 203, 14.5, "#aef0c8");
  box(ctx, VIEW.w - 240, 128, 218, 84);
  const mm = Math.floor(s.timeLeft / 60), ss = Math.floor(s.timeLeft % 60);
  label(ctx, "DAYLIGHT", VIEW.w - 222, 152, 14, GOLD);
  label(ctx, `${mm}:${String(ss).padStart(2, "0")}`, VIEW.w - 222, 184, 30,
    s.timeLeft < 30 ? "#ff7a5c" : INK);
  bar(ctx, VIEW.w - 138, 166, 98, 11, s.fuel / 100, s.fuel < 22 ? "#ff7a5c" : "#8fd98a");
  label(ctx, "FUEL", VIEW.w - 138, 160, 11.5);
  const windKt = Math.hypot(s.windX, s.windZ) * 1.944;
  const windFrom = (bearingTo(0, 0, -s.windX, -s.windZ) + 360) % 360;
  label(ctx, `WIND ${pad3(windFrom)}° / ${Math.round(windKt)} kt`, VIEW.w - 222, 204, 13.5);
  drawCompassTape(ctx, hdg);
  if (G.mode === "flying" || G.mode === "paused") drawObjective(ctx, G, t);
  drawCourseMap(ctx, G);
  if (s.stall && (t % 0.7) < 0.45) {
    ctx.font = "800 44px Verdana, sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "rgba(60,10,4,0.55)";
    ctx.fillText("⚠ STALL — NOSE DOWN, THROTTLE UP", VIEW.cx + 2, 252 + 2);
    ctx.fillStyle = "#ff6a4a";
    ctx.fillText("⚠ STALL — NOSE DOWN, THROTTLE UP", VIEW.cx, 252);
    ctx.textAlign = "left";
  }
  if (G.message && t - G.messageAt < 3.4 && G.mode === "flying") {
    ctx.font = "700 27px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillStyle = "rgba(40,24,10,0.6)";
    ctx.fillText(G.message, VIEW.cx + 2, 192 + 2);
    ctx.fillStyle = "#ffe9a8"; ctx.fillText(G.message, VIEW.cx, 192);
    ctx.textAlign = "left";
  }
  for (const f of G.floaters) {
    ctx.font = "800 30px Verdana, sans-serif"; ctx.textAlign = "center";
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1; ctx.textAlign = "left";
  }
  drawInstruments(ctx, G, altMsl, knots, hdg);
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * clamp(frac, 0, 1)), h, 5); ctx.fill();
}

function drawCompassTape(ctx, hdg) {
  const w = 430, x = VIEW.cx - w / 2, y = 18;
  box(ctx, x, y, w, 62, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 4, w - 12, 54, 9); ctx.clip();
  const pxPerDeg = 4.6;
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = VIEW.cx + (deg - hdg + ((hdg - deg + 540) % 360) - 180 + (deg - hdg)) * 0 +
      (((deg - hdg + 540) % 360) - 180) * pxPerDeg;
    if (tx < x + 8 || tx > x + w - 8) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? GOLD : "rgba(255,240,210,0.5)";
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(tx, y + 40); ctx.lineTo(tx, y + (major ? 24 : 32)); ctx.stroke();
    if (major) {
      const names = { 0: "N", 90: "E", 180: "S", 270: "W" };
      label(ctx, names[deg] || pad3(deg), tx, y + 20, deg % 90 === 0 ? 17 : 12.5,
        deg % 90 === 0 ? GOLD : DIM, "center");
    }
  }
  ctx.restore();
  ctx.fillStyle = "#ff6a4a";
  ctx.beginPath();
  ctx.moveTo(VIEW.cx - 8, y + 62); ctx.lineTo(VIEW.cx + 8, y + 62); ctx.lineTo(VIEW.cx, y + 50);
  ctx.closePath(); ctx.fill();
  label(ctx, `HDG ${pad3(hdg)}°`, VIEW.cx, y + 92, 21, INK, "center");
}

function drawObjective(ctx, G, t) {
  const s = G.s, ring = targetOf(s);
  let text, tx, tz, talt;
  if (ring) {
    text = `FLY THROUGH RING ${ring.index + 1} OF ${s.rings.length}`;
    tx = ring.x; tz = ring.z; talt = ring.alt;
  } else if (!s.landed) {
    text = "LAND ON THE SALT-FLAT RUNWAY — GENTLE, ALIGNED, SLOW";
    tx = 0; tz = -60; talt = 0;
  } else text = "ROLL TO A STOP";
  const dist = Math.round(Math.hypot(tx - s.x, tz - s.z));
  box(ctx, VIEW.cx - 300, 122, 600, 40, 20);
  label(ctx, ring || !s.landed ? `${text} · ${dist} m` : text,
    VIEW.cx, 149, 17.5, "#ffe9a8", "center");
  // Marker diamond on the target, or an edge arrow when it is off-screen.
  const p = G.cam ? G.cam.project(tx, talt, tz) : null;
  const bearing = bearingTo(s.x, s.z, tx, tz);
  let rel = ((bearing - headingDeg(s) + 540) % 360) - 180;
  if (p && p.x > 30 && p.x < VIEW.w - 30 && p.y > 90 && p.y < 590) {
    const r = 17 + 3 * Math.sin(t * 5);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y);
    ctx.closePath(); ctx.stroke();
    label(ctx, `${dist} m`, p.x, p.y + r + 20, 15, GOLD, "center");
  } else {
    const ax = clamp(VIEW.cx + Math.sin(rel * Math.PI / 180) * 520, 70, VIEW.w - 70);
    const ay = Math.abs(rel) > 120 ? 520 : 300;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel * Math.PI / 180);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(0, -30); ctx.lineTo(17, 16); ctx.lineTo(0, 6); ctx.lineTo(-17, 16);
    ctx.closePath(); ctx.fill(); ctx.restore();
    label(ctx, `${dist} m`, ax, ay + 44, 15, GOLD, "center");
  }
}

function drawCourseMap(ctx, G) {
  const s = G.s, x = VIEW.w - 196, y = 404, w = 174, h = 174;
  box(ctx, x, y, w, h, 14);
  label(ctx, "SURVEY CHART", x + w / 2, y + 22, 12.5, GOLD, "center");
  const scale = 0.032, cx = x + w / 2 - 16, cy = y + h / 2 + 8;
  const map = (wx, wz) => [cx + wx * scale, cy - wz * scale];
  ctx.strokeStyle = "rgba(255,240,210,0.85)"; ctx.lineWidth = 3;
  const [rx0, ry0] = map(0, -260), [rx1, ry1] = map(0, 460);
  ctx.beginPath(); ctx.moveTo(rx0, ry0); ctx.lineTo(rx1, ry1); ctx.stroke();
  s.rings.forEach((ring, i) => {
    const [px, py] = map(ring.x, ring.z);
    ctx.fillStyle = ring.passed ? "#6ee6a0" : i === s.nextRing ? GOLD : "rgba(160,225,240,0.8)";
    ctx.beginPath(); ctx.arc(px, py, i === s.nextRing ? 6 : 4.2, 0, Math.PI * 2); ctx.fill();
    label(ctx, String(i + 1), px + 7, py + 4, 11, DIM);
  });
  const [px, py] = map(s.x, s.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(s.heading);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill(); ctx.restore();
  label(ctx, "N ↑", x + w - 34, y + 22, 12, DIM);
}

// Lit cockpit strip: horizon, speed, altimeter, compass, throttle, fuel.
function drawInstruments(ctx, G, altFt, knots, hdg) {
  const s = G.s, y0 = 600;
  const grad = ctx.createLinearGradient(0, y0, 0, VIEW.h);
  grad.addColorStop(0, "#4a3421"); grad.addColorStop(0.12, "#33241a"); grad.addColorStop(1, "#1d130d");
  ctx.fillStyle = grad; ctx.fillRect(0, y0, VIEW.w, VIEW.h - y0);
  ctx.fillStyle = "#c9962e"; ctx.fillRect(0, y0, VIEW.w, 3);
  const dial = (cx, r, title, drawFace) => {
    ctx.fillStyle = "#120d09";
    ctx.beginPath(); ctx.arc(cx, y0 + 50, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#c9962e"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, y0 + 50, r, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, y0 + 50, r - 3, 0, Math.PI * 2); ctx.clip();
    drawFace(cx, y0 + 50, r - 3);
    ctx.restore();
    label(ctx, title, cx, y0 + 50 + r + 16, 12, GOLD, "center");
  };
  // Artificial horizon.
  dial(362, 46, "HORIZON", (cx, cy, r) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-s.roll);
    const off = clamp(s.pitch * 62, -30, 30);
    ctx.fillStyle = "#5f9fd4"; ctx.fillRect(-r, -r + off, r * 2, r - off);
    ctx.fillStyle = "#b9743f"; ctx.fillRect(-r, off, r * 2, r);
    ctx.fillStyle = "#fff6e0"; ctx.fillRect(-r, off - 1.2, r * 2, 2.4);
    ctx.restore();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 8, cy); ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx + 8, cy); ctx.lineTo(cx + 26, cy); ctx.stroke();
  });
  const needleDial = (cx, title, value, max, unit, redFrom) =>
    dial(cx, 46, title, (x, y, r) => {
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
        ctx.strokeStyle = redFrom !== null && i / 10 >= redFrom ? "#ff6a4a" : DIM;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
        ctx.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
        ctx.stroke();
      }
      const a = Math.PI * 0.75 + clamp(value / max, 0, 1) * Math.PI * 1.5;
      ctx.strokeStyle = "#ffd76a"; ctx.lineWidth = 3.6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * (r - 11), y + Math.sin(a) * (r - 11)); ctx.stroke();
      ctx.fillStyle = "#c9962e";
      ctx.beginPath(); ctx.arc(x, y, 4.6, 0, Math.PI * 2); ctx.fill();
      label(ctx, unit, x, y + 24, 11.5, DIM, "center");
    });
  needleDial(492, "AIRSPEED", knots, 160, "knots", 0.82);
  needleDial(622, "ALTIMETER", altFt % 1000, 1000, `${Math.floor(altFt / 1000)},000s ft`, null);
  // Compass card.
  dial(752, 46, "COMPASS", (x, y, r) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-hdg * Math.PI / 180);
    const names = ["N", "E", "S", "W"];
    names.forEach((n, i) => {
      const a = i * Math.PI / 2;
      label(ctx, n, Math.sin(a) * (r - 13), -Math.cos(a) * (r - 13) + 6, 16,
        n === "N" ? "#ff8a6a" : INK, "center");
    });
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      ctx.strokeStyle = DIM; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(Math.sin(a) * (r - 6), -Math.cos(a) * (r - 6));
      ctx.lineTo(Math.sin(a) * (r - 1), -Math.cos(a) * (r - 1));
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = "#ffd76a";
    ctx.beginPath(); ctx.moveTo(x - 6, y - r + 2); ctx.lineTo(x + 6, y - r + 2);
    ctx.lineTo(x, y - r + 12); ctx.closePath(); ctx.fill();
  });
  needleDial(882, "FUEL", s.fuel, 100, "percent", null);
  // Throttle quadrant (also mouse-draggable).
  const qx = 1018, qy = y0 + 14, qh = 84;
  label(ctx, "THROTTLE", qx + 34, y0 + 112, 12, GOLD, "center");
  ctx.fillStyle = "#120d09";
  ctx.beginPath(); ctx.roundRect(qx, qy, 68, qh, 10); ctx.fill();
  ctx.strokeStyle = "#c9962e"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = "rgba(255,215,106,0.85)";
  ctx.fillRect(qx + 29, qy + 8 + (1 - s.throttle) * (qh - 16), 10,
    s.throttle * (qh - 16));
  const hy = qy + 8 + (1 - s.throttle) * (qh - 16);
  ctx.fillStyle = "#c93a2e";
  ctx.beginPath(); ctx.roundRect(qx + 8, hy - 8, 52, 17, 8); ctx.fill();
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath(); ctx.arc(qx + 34, hy, 4.5, 0, Math.PI * 2); ctx.fill();
  // Left plaque: sortie + controls reminder.
  label(ctx, s.sortie.name.toUpperCase(), 30, y0 + 38, 15.5, GOLD);
  label(ctx, "↑↓ pitch · ←→ roll", 30, y0 + 62, 14.5);
  label(ctx, "Shift/Ctrl throttle · drag mouse", 30, y0 + 84, 14.5);
  label(ctx, `P pause · H help · M ${G.muted ? "unmute" : "mute"} · R restart`, 30, y0 + 106, 14.5);
  // Warning lamps.
  const lamp = (y, text, on, color) => {
    ctx.fillStyle = on ? color : "rgba(255,255,255,0.13)";
    ctx.beginPath(); ctx.roundRect(1124, y0 + y, 122, 28, 8); ctx.fill();
    label(ctx, text, 1185, y0 + y + 20, 14, on ? "#241408" : DIM, "center", 800);
  };
  lamp(14, "STALL", s.stall, "#ff6a4a");
  lamp(48, "GEAR ▼", true, "#8fd98a");
  lamp(82, s.ringsHit >= s.rings.length ? "LAND ✓" : `RING ${s.ringsHit}/${s.rings.length}`,
    s.ringsHit >= s.rings.length, GOLD);
}

// ---------- screens & buttons ----------
export function titleButtons(G) {
  const cards = SORTIES.map((sortie, i) => ({
    id: `sortie${i}`, x: 150 + i * 340, y: 452, w: 300, h: 128, sortie,
  }));
  return [
    ...cards,
    { id: "start", x: VIEW.cx - 170, y: 606, w: 340, h: 62, label: "▶  TAKE OFF" },
    { id: "help", x: 34, y: 640, w: 128, h: 46, label: "?  HELP" },
    { id: "mute", x: VIEW.w - 162, y: 640, w: 128, h: 46, label: G.muted ? "🔇 MUTED" : "🔊 SOUND" },
  ];
}
export function endButtons(G) {
  const list = [
    { id: "again", x: VIEW.cx - 330, y: 566, w: 300, h: 58, label: "↻  FLY AGAIN" },
    { id: "title", x: VIEW.cx + 30, y: 566, w: 300, h: 58, label: "☰  TITLE" },
  ];
  if (G.mode === "victory" && G.sortieIndex < SORTIES.length - 1)
    list.splice(1, 0, { id: "next", x: VIEW.cx - 150, y: 486, w: 300, h: 58, label: "▶  NEXT SORTIE" });
  return list;
}
function drawButton(ctx, b, G, primary = false) {
  const hover = G.pointer.x >= b.x && G.pointer.x <= b.x + b.w &&
    G.pointer.y >= b.y && G.pointer.y <= b.y + b.h;
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14);
  ctx.fillStyle = primary ? (hover ? "#e8a83e" : "#c9962e") : hover ? "rgba(70,48,26,0.92)" : PANEL;
  ctx.fill();
  ctx.strokeStyle = primary ? "#ffe9a8" : EDGE; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 9, 23,
    primary ? "#2a1a08" : INK, "center", 800);
}

export function drawTitle(ctx, G, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, 460);
  grad.addColorStop(0, "rgba(24,14,8,0.62)"); grad.addColorStop(1, "rgba(24,14,8,0)");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.w, 460);
  ctx.textAlign = "center";
  ctx.font = "800 92px Georgia, serif";
  ctx.fillStyle = "rgba(40,22,8,0.75)"; ctx.fillText("SIROCCO SURVEY", VIEW.cx + 3, 128);
  ctx.fillStyle = "#ffe9a8"; ctx.fillText("SIROCCO SURVEY", VIEW.cx, 125);
  ctx.font = "italic 600 30px Georgia, serif"; ctx.fillStyle = INK;
  ctx.fillText("Charting the Glass Dunes — three sorties, one brass aeroplane", VIEW.cx, 172);
  ctx.font = "600 19px Verdana, sans-serif"; ctx.fillStyle = DIM;
  ctx.fillText("Take off · thread every glowing survey ring in order · land home on the salt flat",
    VIEW.cx, 206);
  ctx.textAlign = "left";
  for (const b of titleButtons(G)) {
    if (b.sortie) {
      const selected = G.sortieIndex === b.sortie.id - 1;
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16);
      ctx.fillStyle = selected ? "rgba(96,62,24,0.94)" : "rgba(26,18,12,0.78)";
      ctx.fill();
      ctx.strokeStyle = selected ? GOLD : EDGE; ctx.lineWidth = selected ? 3.4 : 1.6; ctx.stroke();
      label(ctx, b.sortie.name.toUpperCase(), b.x + 20, b.y + 36, 17.5, selected ? GOLD : INK);
      wrapText(ctx, b.sortie.brief, b.x + 20, b.y + 58, b.w - 40, 14, 18, DIM);
      const best = G.best[b.sortie.id - 1];
      label(ctx, `${b.sortie.rings.length} rings · ${Math.round(b.sortie.timeLimit / 60)} min${best ? ` · best ${best.toLocaleString("en-US")}` : ""}`,
        b.x + 20, b.y + b.h - 14, 14, "#aef0c8");
    } else drawButton(ctx, b, G, b.id === "start");
  }
  box(ctx, VIEW.cx - 520, 414, 1040, 34, 17);
  label(ctx, "↑↓ pitch · ←→ roll · Shift/Ctrl throttle · Space brake · drag mouse · wheel throttle · Enter start",
    VIEW.cx, 437, 16, INK, "center");
}
function wrapText(ctx, text, x, y, maxW, size, lineH, color) {
  ctx.font = `600 ${size}px Verdana, sans-serif`; ctx.fillStyle = color;
  let line = "", yy = y;
  for (const word of text.split(" ")) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, x, yy); yy += lineH; line = "";
    }
    line += word + " ";
  }
  if (line) ctx.fillText(line, x, yy);
}

export function drawEnd(ctx, G) {
  const s = G.s, won = G.mode === "victory";
  ctx.fillStyle = "rgba(16,10,6,0.45)"; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  box(ctx, VIEW.cx - 380, 120, 760, 340, 22);
  ctx.textAlign = "center";
  ctx.font = "800 58px Georgia, serif";
  ctx.fillStyle = won ? "#aef0c8" : "#ff9a7a";
  ctx.fillText(won ? "✦ SURVEY COMPLETE ✦" : "SORTIE LOST", VIEW.cx, 196);
  ctx.font = "italic 600 22px Georgia, serif"; ctx.fillStyle = INK;
  ctx.fillText(s.reason, VIEW.cx, 234);
  ctx.textAlign = "left";
  const rows = [
    ["Rings charted", `${s.ringsHit} / ${s.rings.length}${s.centreHits ? `  (${s.centreHits} dead centre)` : ""}`],
    ["Landing", won ? `${s.landingGrade || "Firm"} — home on the salt` : "—"],
    ["Daylight left", `${Math.floor(s.timeLeft / 60)}:${String(Math.floor(s.timeLeft % 60)).padStart(2, "0")} · fuel ${Math.round(s.fuel)}%`],
    ["FINAL SCORE", s.score.toLocaleString("en-US")],
  ];
  rows.forEach(([k, v], i) => {
    const y = 286 + i * 44, last = i === rows.length - 1;
    label(ctx, k, VIEW.cx - 300, y, last ? 22 : 19, last ? GOLD : DIM);
    label(ctx, v, VIEW.cx + 300, y, last ? 32 : 21, last ? "#ffe9a8" : INK, "right", 800);
  });
  for (const b of endButtons(G)) drawButton(ctx, b, G, b.id === "next" || b.id === "again");
}

export function drawHelp(ctx, G) {
  ctx.fillStyle = "rgba(16,10,6,0.72)"; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  box(ctx, VIEW.cx - 420, 74, 840, 572, 22);
  ctx.textAlign = "center";
  ctx.font = "800 42px Georgia, serif"; ctx.fillStyle = "#ffe9a8";
  ctx.fillText("PILOT'S HANDBOOK", VIEW.cx, 136);
  ctx.textAlign = "left";
  const lines = [
    ["GOAL", "Take off, fly through every numbered survey ring in order, then land"],
    ["", "back on the salt-flat runway and roll to a stop before daylight ends."],
    ["PITCH", "↑ / W climb · ↓ / S descend  (or drag the mouse up / down)"],
    ["ROLL", "← → / A D bank and turn  (or drag the mouse sideways)"],
    ["THROTTLE", "Shift up · Ctrl or C down · mouse wheel · drag the brass lever"],
    ["BRAKE", "Space — air-brake for steep, slow approaches"],
    ["STALL", "Below ~51 kt with the nose up, lift quits. Nose down, throttle up."],
    ["LANDING", "Aligned with the strip, gentle sink, under ~113 kt, wings level."],
    ["", "Four white PAPI lamps = too high; four red = too low."],
    ["WIND", "Gusts push you off course — watch the windsock and the HUD."],
    ["KEYS", "P pause · H help · M mute · R restart · Enter start / confirm"],
  ];
  lines.forEach(([k, v], i) => {
    label(ctx, k, VIEW.cx - 372, 190 + i * 40, 17, GOLD);
    label(ctx, v, VIEW.cx - 238, 190 + i * 40, 17.5, INK, "left", 600);
  });
  label(ctx, "Click anywhere or press H / Esc to close", VIEW.cx, 620, 16, DIM, "center");
}
export function drawPause(ctx) {
  ctx.fillStyle = "rgba(16,10,6,0.55)"; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = "center";
  ctx.font = "800 64px Georgia, serif"; ctx.fillStyle = "#ffe9a8";
  ctx.fillText("PAUSED", VIEW.cx, 340);
  ctx.font = "600 21px Verdana, sans-serif"; ctx.fillStyle = INK;
  ctx.fillText("Press P or click to fly on", VIEW.cx, 386);
  ctx.textAlign = "left";
}
