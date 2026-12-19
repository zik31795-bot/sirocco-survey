// main.js — Sirocco Survey: game state machine, main loop, event effects
// (particles, floaters, sound cues) and button handling. Physics lives in
// flight.js, drawing in render.js/hud.js, the world in world.js.

import { SORTIES, clamp, terrainHeight } from "./world.js";
import { createSortieState, headingDeg, stepFlight, targetOf } from "./flight.js";
import { drawScene } from "./render.js";
import { drawEnd, drawHUD, drawHelp, drawPause, drawTitle, endButtons, titleButtons } from "./hud.js";
import { createInput } from "./input.js";
import { SoundEngine } from "./audio.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const sound = new SoundEngine();

const G = {
  mode: "title",            // title | flying | paused | victory | defeat
  help: false, frozen: false, crashedPose: false,
  sortieIndex: 0, s: null, // posed just below
  particles: [], floaters: [], best: [0, 0, 0],
  pointer: { x: -1, y: -1 }, muted: false,
  message: "", messageAt: -9, t: 0, cam: null, leverDrag: false,
};

G.s = titlePose(createSortieState(SORTIES[0]));

function startSortie(index) {
  G.sortieIndex = clamp(index, 0, SORTIES.length - 1);
  G.s = createSortieState(SORTIES[G.sortieIndex]);
  G.particles = []; G.floaters = []; G.crashedPose = false;
  G.mode = "flying"; G.help = false;
  G.message = "Throttle up (Shift), then ↑ to rotate at 55 kt";
  G.messageAt = G.t;
  sound.ensure(); sound.click();
}
// Title backdrop: the plane on final over the strip, rings ahead.
export function titlePose(s) {
  s.x = 0; s.z = -360; s.alt = 34; s.heading = 0; s.pitch = 0.04; s.roll = -0.07;
  s.speed = 40; s.throttle = 0.55; s.onGround = false; s.propAngle = 0.7;
  s.camLift = -6.2; // lower camera: plane rides higher in the title frame
  return s;
}
function toTitle() {
  G.mode = "title"; G.crashedPose = false;
  G.s = titlePose(createSortieState(SORTIES[G.sortieIndex]));
  G.particles = []; G.floaters = [];
}
function burst(x, y, z, colors, n = 42, speed = 26, size = 1.0) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
    G.particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(b) * speed * (0.4 + Math.random()),
      vy: Math.sin(b) * speed * 0.7 + 4,
      vz: Math.sin(a) * Math.cos(b) * speed * (0.4 + Math.random()),
      life: 0, maxLife: 0.9 + Math.random() * 0.9, size: size * (0.6 + Math.random()),
      color: colors[i % colors.length], alpha: 0.95, grav: -7,
    });
  }
  // Particles count down from maxLife; start them full.
  for (const p of G.particles) if (p.life === 0) p.life = p.maxLife;
}

function handleEvents(events) {
  const s = G.s;
  for (const e of events) {
    if (e === "takeoff") { sound.tone(520, 0.25, "triangle", 0.12, 0, 780); }
    if (e === "ring" || e === "centre") {
      sound.ringChime(s.combo);
      const ring = s.rings[s.nextRing - 1];
      if (ring) burst(ring.x, ring.alt, ring.z,
        e === "centre" ? ["#ffcf6a", "#aef0c8", "#ffffff"] : ["#ffcf6a", "#8fd8e8"]);
      G.floaters.push({ text: e === "centre" ? "DEAD CENTRE" : `RING ${s.ringsHit} ✓`,
        x: 640, y: 350, life: 1.6, maxLife: 1.6, color: "#ffe9a8" });
    }
    if (e === "miss") sound.tone(240, 0.3, "triangle", 0.12, 0, 170);
    if (e === "touchdown") {
      sound.touchdown();
      burst(s.x, s.alt, s.z, ["#e8d9b0", "#cbb27e"], 30, 13, 1.3);
    }
    if (e === "crash") {
      sound.crash(); G.crashedPose = true;
      burst(s.x, s.alt + 3, s.z, ["#5a4a3e", "#c96a3a", "#e8d9b0"], 70, 30, 1.6);
    }
    if (e === "victory") {
      sound.victory();
      burst(s.x, s.alt + 14, s.z + 30, ["#ffcf6a", "#aef0c8", "#8fd8e8", "#ff9a7a"], 90, 34, 1.2);
      G.best[G.sortieIndex] = Math.max(G.best[G.sortieIndex], s.score);
    }
    if (e === "timeout") sound.defeat();
  }
  if (s.outcome && G.mode === "flying") {
    G.mode = s.outcome;
    if (s.outcome === "defeat" && !events.includes("crash")) sound.defeat();
  }
  if (s.message && s.messageAt !== G._lastMsgAt) {
    G.message = s.message; G.messageAt = G.t; G._lastMsgAt = s.messageAt;
  }
}

function update(dt) {
  G.t += dt;
  const s = G.s;
  if (G.mode === "flying" && !G.help) {
    const input = inputCtl.poll();
    const steps = 2;
    for (let i = 0; i < steps; i++) handleEvents(stepFlight(s, input, dt / steps));
    if (s.stall) sound.stallBeep(G.t);
    // Exhaust puffs, ground dust, wingtip vapour in a hard bank.
    if (s.throttle > 0.25 && Math.random() < 0.75) {
      const back = 9;
      G.particles.push({
        x: s.x - Math.sin(s.heading) * back, y: s.alt - 0.6,
        z: s.z - Math.cos(s.heading) * back,
        vx: (Math.random() - 0.5) * 3, vy: 1.2, vz: (Math.random() - 0.5) * 3,
        life: 0.8, maxLife: 0.8, size: 0.9, color: "#d8cbb4", alpha: 0.4,
      });
    }
    if (s.onGround && s.speed > 14) {
      G.particles.push({
        x: s.x + (Math.random() - 0.5) * 8, y: s.alt - 1,
        z: s.z - Math.cos(s.heading) * 6,
        vx: 0, vy: 2.4, vz: 0, life: 1.1, maxLife: 1.1,
        size: 1.6, color: "#e0c896", alpha: 0.5,
      });
    }
    if (!s.onGround && Math.abs(s.roll) > 0.72 && s.speed > 42) {
      for (const side of [-1, 1]) G.particles.push({
        x: s.x + Math.cos(s.heading) * side * 8.5, y: s.alt,
        z: s.z - Math.sin(s.heading) * side * 8.5,
        vx: 0, vy: 0, vz: 0, life: 0.55, maxLife: 0.55,
        size: 1.1, color: "#ffffff", alpha: 0.55,
      });
    }
  }
  if (G.mode === "defeat" && G.crashedPose && Math.random() < 0.5) {
    G.particles.push({
      x: s.x + (Math.random() - 0.5) * 5, y: s.alt + 3, z: s.z + (Math.random() - 0.5) * 5,
      vx: 0.8, vy: 5.5, vz: 0.4, life: 2.4, maxLife: 2.4,
      size: 2.0, color: "#5a4a3e", alpha: 0.5,
    });
  }
  for (const p of G.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.grav) p.vy += p.grav * dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0).slice(-420);
  for (const f of G.floaters) { f.life -= dt; f.y -= dt * 44; }
  G.floaters = G.floaters.filter((f) => f.life > 0);
  sound.updateEngine(s.throttle, s.speed,
    (G.mode === "flying" || G.mode === "paused") && !s.outcome);
}

function render() {
  drawScene(ctx, G, G.t);
  if (G.mode === "title") drawTitle(ctx, G, G.t);
  else {
    drawHUD(ctx, G, G.t);
    if (G.mode === "victory" || G.mode === "defeat") drawEnd(ctx, G);
    if (G.mode === "paused") drawPause(ctx);
  }
  if (G.help) drawHelp(ctx, G);
}

// ---------- controls wiring ----------
const inputCtl = createInput(canvas, {
  onKey(k) {
    sound.ensure();
    if (k === "m") { G.muted = !G.muted; sound.setMuted(G.muted); return; }
    if (k === "h") { G.help = !G.help; return; }
    if (G.help) { if (k === "escape" || k === "enter") G.help = false; return; }
    if (G.mode === "title") {
      if (k === "enter" || k === " ") startSortie(G.sortieIndex);
      if (["1", "2", "3"].includes(k)) { G.sortieIndex = Number(k) - 1; toTitle(); }
    } else if (G.mode === "flying") {
      if (k === "p" || k === "escape") G.mode = "paused";
      if (k === "r") startSortie(G.sortieIndex);
    } else if (G.mode === "paused") {
      if (k === "p" || k === "escape" || k === "enter") G.mode = "flying";
      if (k === "r") startSortie(G.sortieIndex);
    } else { // victory / defeat
      if (k === "enter" || k === "r") {
        if (G.mode === "victory" && G.sortieIndex < SORTIES.length - 1 && k === "enter")
          startSortie(G.sortieIndex + 1);
        else startSortie(G.sortieIndex);
      }
      if (k === "escape") toTitle();
    }
  },
  onPointerDown(x, y) {
    sound.ensure();
    G.pointer = { x, y };
    if (G.help) { G.help = false; return; }
    if (G.mode === "paused") { G.mode = "flying"; return; }
    // Brass throttle lever drag.
    if ((G.mode === "flying") && x > 998 && x < 1090 && y > 600 && y < 706) {
      G.leverDrag = true;
      G.s.throttle = clamp(1 - (y - 624) / 70, 0, 1);
      return;
    }
    const buttons = G.mode === "title" ? titleButtons(G)
      : (G.mode === "victory" || G.mode === "defeat") ? endButtons(G) : [];
    for (const b of buttons) {
      if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
      sound.click();
      if (b.sortie) { G.sortieIndex = b.sortie.id - 1; toTitle(); }
      else if (b.id === "start") startSortie(G.sortieIndex);
      else if (b.id === "help") G.help = true;
      else if (b.id === "mute") { G.muted = !G.muted; sound.setMuted(G.muted); }
      else if (b.id === "again") startSortie(G.sortieIndex);
      else if (b.id === "next") startSortie(G.sortieIndex + 1);
      else if (b.id === "title") toTitle();
      return;
    }
  },
  onPointerUp() { G.leverDrag = false; },
  onWheel(dir) {
    if (G.mode === "flying") G.s.throttle = clamp(G.s.throttle + dir * 0.09, 0, 1);
  },
});
canvas.addEventListener("pointermove", (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * canvas.width / r.width;
  const y = (e.clientY - r.top) * canvas.height / r.height;
  G.pointer = { x, y };
  if (G.leverDrag) G.s.throttle = clamp(1 - (y - 624) / 70, 0, 1);
});

// Screenshot staging + a small hook for headless playtests (not visible UI).
const shot = new URLSearchParams(location.search).get("shot");
if (shot) stageShot(G, shot);
window.__game = {
  snapshot: () => ({
    mode: G.mode, sortie: G.sortieIndex + 1, help: G.help, muted: G.muted,
    x: Math.round(G.s.x), z: Math.round(G.s.z), alt: Math.round(G.s.alt),
    agl: Math.round(G.s.alt - terrainHeight(G.s.x, G.s.z)),
    heading: Math.round(headingDeg(G.s)), speedKt: Math.round(G.s.speed * 1.944),
    throttle: +G.s.throttle.toFixed(2), pitch: +G.s.pitch.toFixed(3),
    roll: +G.s.roll.toFixed(3), onGround: G.s.onGround, stall: G.s.stall,
    score: G.s.score, ringsHit: G.s.ringsHit, rings: G.s.rings.length,
    nextRing: G.s.nextRing, timeLeft: Math.round(G.s.timeLeft),
    fuel: Math.round(G.s.fuel), outcome: G.s.outcome, reason: G.s.reason,
    target: targetOf(G.s) ? { x: targetOf(G.s).x, z: targetOf(G.s).z } : null,
  }),
  start: (i = 0) => startSortie(i),
  stage: (name) => stageShot(G, name),
  set: (patch) => { Object.assign(G.s, patch); },
  setMode: (mode) => { G.mode = mode; },
};

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!G.frozen) update(dt);
  else G.t += 0; // staged poses hold still for the camera
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
