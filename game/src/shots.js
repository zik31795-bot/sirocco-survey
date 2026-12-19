// shots.js — deterministic staging for screenshots (?shot=cover|title|
// victory|defeat). Each pose is a real game state rendered by the normal
// scene/HUD code; the simulation is frozen so captures are reproducible.

import { SORTIES, terrainHeight } from "./world.js";
import { createSortieState } from "./flight.js";

export function stageShot(G, name) {
  G.frozen = true;
  G.particles = []; G.floaters = [];
  if (name === "title") {
    G.sortieIndex = 0; G.mode = "title";
    G.s = createSortieState(SORTIES[0]);
    Object.assign(G.s, { x: 0, z: -360, alt: 34, pitch: 0.04, roll: -0.07,
      speed: 40, throttle: 0.55, onGround: false, propAngle: 0.7, camLift: -6.2 });
    return;
  }
  if (name === "cover") {
    // Mid-sortie chase view: banked toward Ring 3 over the dunes at dawn,
    // instruments lit, score and rings on the HUD.
    G.sortieIndex = 0; G.mode = "flying";
    const s = G.s = createSortieState(SORTIES[0]);
    const ring = s.rings[2];
    s.rings[0].passed = s.rings[1].passed = true;
    s.nextRing = 2; s.ringsHit = 2; s.combo = 3; s.centreHits = 1;
    s.x = ring.x - ring.nx * 395; s.z = ring.z - ring.nz * 395;
    s.alt = ring.alt - 17;
    s.heading = Math.atan2(ring.nx, ring.nz);
    s.pitch = 0.045; s.roll = -0.16; s.speed = 57; s.throttle = 0.78;
    s.onGround = false; s.airborneOnce = true; s.vy = 2.4;
    s.score = 4850; s.timeLeft = 171; s.fuel = 74; s.elapsed = 79;
    s.propAngle = 1.1;
    G.message = "Dead centre! +1700"; G.messageAt = G.t;
    G.floaters.push({ text: "+1700", x: 905, y: 292, life: 2.4, maxLife: 2.4, color: "#ffe9a8" });
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      G.particles.push({
        x: s.x - ring.nx * 16 + Math.cos(a) * 11,
        y: s.alt + Math.sin(a) * 7,
        z: s.z - ring.nz * 16 + Math.sin(a) * 11,
        vx: 0, vy: 0, vz: 0, life: 2, maxLife: 2, size: 0.75,
        color: i % 2 ? "#ffcf6a" : "#aef0c8", alpha: 0.9,
      });
    }
    return;
  }
  if (name === "victory") {
    G.sortieIndex = 0; G.mode = "victory";
    const s = G.s = createSortieState(SORTIES[0]);
    s.rings.forEach((r) => { r.passed = true; });
    s.nextRing = s.rings.length; s.ringsHit = s.rings.length; s.centreHits = 2;
    s.x = 0; s.z = 150; s.alt = 1.4; s.heading = 0; s.speed = 0; s.throttle = 0.08;
    s.onGround = true; s.landed = true; s.landingGrade = "Feather";
    s.score = 12840; s.timeLeft = 76; s.fuel = 49; s.elapsed = 174;
    s.outcome = "victory";
    s.reason = "Every ring charted and the plane home on the salt.";
    return;
  }
  if (name === "defeat") {
    G.sortieIndex = 1; G.mode = "defeat"; G.crashedPose = true;
    const s = G.s = createSortieState(SORTIES[1]);
    s.rings.slice(0, 3).forEach((r) => { r.passed = true; });
    s.nextRing = 3; s.ringsHit = 3; s.combo = 0;
    s.x = -1180; s.z = 760; s.alt = terrainHeight(s.x, s.z) + 2.2;
    s.heading = 2.55; s.pitch = -0.06; s.roll = 0.42;
    s.speed = 0; s.throttle = 0; s.onGround = true;
    s.score = 3400; s.timeLeft = 132; s.fuel = 41; s.elapsed = 153;
    s.outcome = "defeat";
    s.reason = "Came down in the glass dunes. The chart stays unfinished.";
    for (let i = 0; i < 30; i++) {
      G.particles.push({
        x: s.x + Math.sin(i * 2.4) * (3 + i * 0.35),
        y: s.alt + 3 + i * 1.15,
        z: s.z + Math.cos(i * 1.9) * (3 + i * 0.3),
        vx: 0, vy: 0, vz: 0, life: 3, maxLife: 3,
        size: 1.5 + i * 0.13, color: i % 3 ? "#5a4a3e" : "#8a7460", alpha: 0.5,
      });
    }
  }
}
