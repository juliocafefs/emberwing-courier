// Flight model: throttle, pitch, roll, stall, fuel, damage and landings.
// Speeds are knots on the instruments, metres per second in the world.

import { clamp, terrainHeight, isOnRunway, wrapAngle } from "./world.js";

export const KNOT = 0.514444;

export function newPlane(mission) {
  return {
    x: mission.start.x, y: mission.start.y, z: mission.start.z,
    heading: mission.start.heading, pitch: 0.02, roll: 0,
    speed: mission.start.speed, throttle: 0.62, vertical: 0,
    fuel: mission.fuel, hull: 100, gear: true, flaps: false, lights: true,
    stalled: false, grounded: false, crashed: false, landed: false,
    cargoAboard: Boolean(mission.cargo), prop: 0, shake: 0,
  };
}

// controls: { pitch:-1..1, roll:-1..1, rudder:-1..1, throttleDelta, brake }
export function stepFlight(plane, controls, dt, wind) {
  if (plane.crashed || plane.landed) { plane.prop += dt * 2; return []; }
  const events = [];
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  plane.fuel = Math.max(0, plane.fuel - dt * (0.22 + plane.throttle * 0.85));

  const authority = clamp(plane.speed / 95, 0.25, 1.25);
  plane.roll += (controls.roll * 0.95 - plane.roll) * Math.min(1, dt * 3.4);
  plane.pitch = clamp(plane.pitch + controls.pitch * 0.55 * authority * dt, -0.62, 0.58);
  if (controls.pitch === 0) plane.pitch += (0.015 - plane.pitch) * Math.min(1, dt * 0.55);

  // Coordinated turn: bank does the turning, rudder only trims it.
  const turnRate = Math.tan(clamp(plane.roll, -1.1, 1.1)) * 9.81
    / Math.max(24, plane.speed * KNOT) * 0.92;
  plane.heading = wrapAngle(plane.heading + (turnRate + controls.rudder * 0.12 * authority) * dt);

  // Energy: thrust, drag, gravity along the flight path, flap and gear drag.
  const thrust = plane.throttle * 62;
  const drag = 0.00145 * plane.speed * plane.speed
    + (plane.gear ? 3.2 : 0) + (plane.flaps ? 6.5 : 0) + (controls.brake ? 16 : 0)
    + Math.abs(plane.roll) * 4.5;
  const gravityAlongPath = Math.sin(plane.pitch) * 34;
  plane.speed = clamp(plane.speed + (thrust - drag - gravityAlongPath) * dt, 0, 235);

  const stallSpeed = plane.flaps ? 52 : 63;
  plane.stalled = plane.speed < stallSpeed && !plane.grounded;
  if (plane.stalled) {
    plane.pitch = clamp(plane.pitch - dt * 0.55, -0.62, 0.58);
    plane.shake = Math.min(1, plane.shake + dt * 3);
    if (!plane._stallWarned) { events.push("stall"); plane._stallWarned = true; }
  } else {
    plane.shake = Math.max(0, plane.shake - dt * 2.4);
    plane._stallWarned = false;
  }

  const liftSink = plane.stalled ? -13 : clamp((plane.speed - stallSpeed) * 0.05, -4, 3);
  plane.vertical = Math.sin(plane.pitch) * plane.speed * KNOT + liftSink;
  const groundSpeed = Math.cos(plane.pitch) * plane.speed * KNOT;
  const windX = wind * 0.8, windZ = -wind * 0.35;
  plane.x += (Math.sin(plane.heading) * groundSpeed + windX) * dt;
  plane.z += (Math.cos(plane.heading) * groundSpeed + windZ) * dt;
  plane.y += plane.vertical * dt;
  plane.y = Math.min(plane.y, 1500);
  plane.prop += dt * (6 + plane.throttle * 46);

  const ground = terrainHeight(plane.x, plane.z);
  const clearance = plane.y - ground;
  if (clearance <= 3.2) {
    const onStrip = isOnRunway(plane.x, plane.z, 6);
    const aligned = Math.abs(wrapAngle(plane.heading)) < 0.34
      || Math.abs(Math.abs(wrapAngle(plane.heading)) - Math.PI) < 0.34;
    const gentle = plane.vertical > -6.5 && Math.abs(plane.roll) < 0.42;
    if (onStrip && aligned && gentle && plane.gear && plane.speed < 128) {
      plane.y = ground + 3.2; plane.grounded = true;
      plane.speed = Math.max(0, plane.speed - dt * (controls.brake ? 34 : 13));
      plane.pitch += (0 - plane.pitch) * Math.min(1, dt * 3);
      plane.roll += (0 - plane.roll) * Math.min(1, dt * 3);
      plane.vertical = 0;
      if (plane.speed < 9) { plane.landed = true; events.push("landed"); }
    } else if (clearance <= 0.4 || plane.vertical < -11 || !plane.gear) {
      plane.y = ground + 1.2;
      plane.hull = Math.max(0, plane.hull - (onStrip ? 34 : 58));
      plane.crashed = true; plane.grounded = true; plane.shake = 1;
      events.push("crash");
    } else {
      // A rough bounce off the meadow: costly, loud, but flyable once.
      plane.y = ground + 5; plane.vertical = Math.abs(plane.vertical) * 0.35;
      plane.pitch = Math.max(plane.pitch, 0.12);
      plane.hull = Math.max(0, plane.hull - 17); plane.shake = 0.8;
      events.push("bounce");
    }
  } else {
    plane.grounded = false;
  }
  if (plane.hull <= 0 && !plane.crashed) { plane.crashed = true; events.push("crash"); }
  return events;
}

// Landing grade shown in the debrief, from sink rate and centreline offset.
export function landingGrade(plane, touchdownSink, centreline) {
  if (plane.crashed) return { word: "Written off", note: "The valley keeps this one. Walk home and try again." };
  const score = 100 - Math.abs(touchdownSink) * 9 - Math.abs(centreline) * 1.4
    - (100 - plane.hull) * 0.5;
  if (score > 86) return { word: "Greased it", note: "Barely a chirp from the tyres. The postmaster applauds." };
  if (score > 68) return { word: "Firm and fair", note: "A working pilot's landing, right where it belonged." };
  if (score > 45) return { word: "Arrived, mostly", note: "The mail survived. The undercarriage has opinions." };
  return { word: "Any landing…", note: "Down in one piece, which the logbook counts as a win." };
}
