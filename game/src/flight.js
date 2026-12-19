// flight.js — the aeroplane and the rules of a sortie: throttle, pitch,
// roll, stall, wind drift, ring scoring, landing judgement and crashes.
// Arcade-honest: speed is earned with throttle and spent in climbs and turns.

import { RUNWAY, buildCourse, clamp, onRunway, terrainHeight } from "./world.js";

export const STALL_SPEED = 26;      // m/s, about 51 knots
export const ROTATE_SPEED = 28;     // m/s to lift off the salt
export const MAX_SPEED = 78;

export function createSortieState(sortie) {
  return {
    sortie, rings: buildCourse(sortie), nextRing: 0,
    // On the runway threshold, engine idling, facing north up the strip.
    x: RUNWAY.x, z: -170, alt: 1.4, heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0.12, vy: 0, onGround: true, airborneOnce: false,
    score: 0, combo: 0, lastRingAt: -99, ringsHit: 0, centreHits: 0,
    timeLeft: sortie.timeLimit, fuel: 100, elapsed: 0,
    windX: sortie.wind.x, windZ: sortie.wind.z, gustPhase: Math.random() * 9,
    stall: false, landed: false, landingGrade: "", outcome: null,
    reason: "", shake: 0, propAngle: 0, message: "", messageAt: -9,
  };
}

export function headingDeg(s) {
  return ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
}
export function targetOf(s) {
  return s.nextRing < s.rings.length ? s.rings[s.nextRing] : null;
}

// Advance the simulation dt seconds. Returns event names for sound/particles:
// "takeoff" "ring" "centre" "stall" "touchdown" "victory" "crash" "timeout".
export function stepFlight(s, input, dt) {
  const events = [];
  if (s.outcome) return events;
  s.elapsed += dt;
  s.timeLeft -= dt;
  if (s.timeLeft <= 0) {
    s.timeLeft = 0;
    if (!s.onGround || s.ringsHit < s.rings.length) {
      s.outcome = "defeat"; s.reason = "Out of daylight — the survey window closed.";
      events.push("timeout"); return events;
    }
  }
  // Throttle lever.
  if (input.throttleUp) s.throttle = clamp(s.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) s.throttle = clamp(s.throttle - dt * 0.65, 0, 1);
  // Fuel burns with throttle; empty tanks mean a glide home or nothing.
  if (s.fuel > 0) s.fuel = Math.max(0, s.fuel - dt * (0.10 + s.throttle * 0.30) * 100 / s.sortie.timeLimit * 1.12);
  const power = s.fuel > 0 ? s.throttle : 0;

  // Attitude: pitch and roll chase the pilot's demand, then settle level.
  const pitchRate = s.onGround ? 0.55 : 1.05;
  s.pitch = clamp(s.pitch + input.pitch * pitchRate * dt, -0.52, 0.55);
  if (!input.pitch && !s.onGround) s.pitch += (0 - s.pitch) * Math.min(1, dt * 0.55);
  if (s.onGround) s.pitch = clamp(s.pitch, 0, 0.30);
  s.roll = clamp(s.roll + input.roll * 2.5 * dt, -1.05, 1.05);
  if (!input.roll) s.roll += (0 - s.roll) * Math.min(1, dt * 2.1);

  // Airspeed: thrust against drag, gravity and the air-brake.
  let accel = power * 16.5 - 0.00285 * s.speed * s.speed
    - 8.6 * Math.sin(s.pitch) - Math.abs(s.roll) * 1.6;
  if (input.brake) accel -= 9;
  if (s.onGround) accel -= 1.1;                    // rolling resistance
  s.speed = clamp(s.speed + accel * dt, 0, MAX_SPEED);
  s.propAngle += dt * (6 + power * 55 + s.speed * 0.35);

  // Stall: too slow with the nose up — lift quits, the nose drops.
  const wasStall = s.stall;
  s.stall = !s.onGround && s.speed < STALL_SPEED && s.pitch > -0.12;
  if (s.stall) {
    s.pitch = clamp(s.pitch - dt * 0.85, -0.5, 0.55);
    if (!wasStall) events.push("stall");
  }

  // Turning: banked lift swings the nose; on the ground, rudder steering.
  if (s.onGround) {
    s.heading += input.roll * dt * 0.35 * clamp(s.speed / 18, 0, 1);
  } else {
    s.heading += Math.sin(s.roll) * 21.5 / Math.max(26, s.speed) * dt;
  }

  // Wind: steady drift plus breathing gusts (worse on later sorties).
  s.gustPhase += dt;
  const gust = Math.sin(s.gustPhase * 0.9) * 0.6 + Math.sin(s.gustPhase * 2.37) * 0.4;
  s.windX = s.sortie.wind.x + gust * s.sortie.gust;
  s.windZ = s.sortie.wind.z + Math.cos(s.gustPhase * 0.71) * s.sortie.gust * 0.55;

  // Move through the air, then let the wind have its say.
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const groundSpeed = s.speed * Math.cos(s.pitch);
  s.x += (fx * groundSpeed + (s.onGround ? 0 : s.windX)) * dt;
  s.z += (fz * groundSpeed + (s.onGround ? 0 : s.windZ)) * dt;

  const ground = terrainHeight(s.x, s.z);
  if (s.onGround) {
    s.alt = ground + 1.4; s.vy = 0;
    const canLift = s.speed >= ROTATE_SPEED && s.pitch > 0.055;
    if (canLift || s.speed >= 46) {
      s.onGround = false; s.airborneOnce = true; s.landed = false;
      events.push("takeoff");
      s.message = "Airborne — climb to Ring 1"; s.messageAt = s.elapsed;
    }
    // Rolling off the strip at speed into rough dunes is a crash.
    if (!onRunway(s.x, s.z, 26) && s.speed > 24) return crash(s, events,
      "Ran off the salt flat into the dunes at speed.");
    if (s.landed && s.ringsHit >= s.rings.length && s.speed < 7) {
      return victory(s, events);
    }
  } else {
    let sink = Math.max(0, (STALL_SPEED + 4 - s.speed)) * 0.42;
    if (s.stall) sink += (STALL_SPEED - s.speed) * 0.85 + 2.5;
    s.vy = Math.sin(s.pitch) * s.speed * 0.94 - sink;
    s.alt += s.vy * dt;
    if (s.alt <= ground + 1.4) {
      s.alt = ground + 1.4;
      return judgeTouchdown(s, events);
    }
  }

  // Survey rings, in order. Cross the hoop's plane inside its radius.
  const ring = targetOf(s);
  if (ring && !s.onGround) {
    const dx = s.x - ring.x, dz = s.z - ring.z, dy = s.alt - ring.alt;
    const along = dx * ring.nx + dz * ring.nz;          // signed distance past plane
    const radial = Math.hypot(dx - along * ring.nx, dz - along * ring.nz, dy);
    const prev = s._prevAlong;
    if (prev !== undefined && prev < 0 && along >= 0) {
      if (radial <= ring.radius) {
        const centre = radial <= ring.radius * 0.36;
        s.combo = (s.elapsed - s.lastRingAt <= 30) ? s.combo + 1 : 1;
        s.lastRingAt = s.elapsed;
        const gained = 1000 + (s.combo - 1) * 200 + (centre ? 500 : 0);
        s.score += gained; s.ringsHit++; if (centre) s.centreHits++;
        s.timeLeft += 8;
        ring.passed = true; s.nextRing++;
        s.message = centre ? `Dead centre! +${gained}` :
          `Ring ${s.ringsHit} charted +${gained}`;
        s.messageAt = s.elapsed;
        events.push(centre ? "centre" : "ring");
        if (!targetOf(s)) {
          s.message = "Course complete — land on the salt flat";
          s.messageAt = s.elapsed;
        }
      } else if (radial <= ring.radius * 2.1) {
        s.combo = 0;
        s.message = "Missed the hoop — circle back"; s.messageAt = s.elapsed;
        events.push("miss");
      }
    }
    s._prevAlong = along;
    if (s.nextRing !== (s._ringSeen ?? 0)) { s._ringSeen = s.nextRing; s._prevAlong = undefined; }
  }
  s.shake = Math.max(0, s.shake - dt * 2.2);
  return events;
}

function judgeTouchdown(s, events) {
  const aligned = Math.abs(((headingDeg(s) + 180) % 360) - 180) <= 32 ||
    Math.abs(headingDeg(s) - 180) <= 32;
  const onStrip = onRunway(s.x, s.z, 4);
  if (!onStrip) {
    return crash(s, events, s.ringsHit >= s.rings.length
      ? "Touched down in the dunes instead of on the strip."
      : "Came down in the glass dunes. The chart stays unfinished.");
  }
  if (!aligned) return crash(s, events, "Landed across the strip and slewed into the salt.");
  if (s.vy < -7.5) return crash(s, events, "Slammed onto the strip — undercarriage folded.");
  if (s.speed > 58) return crash(s, events, "Far too fast at touchdown; ran out of strip.");
  if (Math.abs(s.roll) > 0.62) return crash(s, events, "A wingtip dug in on touchdown.");
  // A landing. Grade it, pay it, and let the rollout finish the sortie.
  s.onGround = true; s.landed = true; s.pitch = 0; s.roll *= 0.3;
  const softness = clamp(1 - Math.abs(s.vy) / 7.5, 0, 1);
  s.landingGrade = softness > 0.78 ? "Feather" : softness > 0.5 ? "Firm" : "Heavy";
  if (s.ringsHit >= s.rings.length) {
    const bonus = 1500 + Math.round(softness * 1200);
    s.score += bonus;
    s.message = `${s.landingGrade} landing +${bonus} — roll to a stop`;
  } else {
    s.message = "Down safe — throttle up and take off again";
  }
  s.messageAt = s.elapsed;
  events.push("touchdown");
  return events;
}

function victory(s, events) {
  s.outcome = "victory";
  s.score += Math.round(s.timeLeft) * 10 + Math.round(s.fuel) * 6;
  s.reason = "Every ring charted and the plane home on the salt.";
  events.push("victory");
  return events;
}
function crash(s, events, reason) {
  s.outcome = "defeat"; s.reason = reason; s.shake = 1;
  s.speed = 0; s.throttle = 0;
  events.push("crash");
  return events;
}
