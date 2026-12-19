// Emberwing Courier: fly the mail over a river valley, thread the lantern
// rings, drop cargo where the mission asks, and land back on runway 36.

import { VIEW, MISSIONS, PALETTE, RUNWAY } from "./config.js";
import { clamp, wrapAngle, buildRings, terrainHeight } from "./world.js";
import { newPlane, stepFlight, landingGrade } from "./flight.js";
import { makeCamera, drawSky, drawTerrain, drawTreesAndVillages, drawRunway, drawCargoTarget, drawRings, drawClouds, drawAircraft, drawPlaneShadow } from "./render.js";
import { panel, drawCompass, drawTapes, drawHorizon, drawGauges, drawMinimap, drawMissionCard, drawObjectiveMarker, drawWarnings, drawControlsHint } from "./hud.js";
import { makeInput } from "./input.js";
import { makeAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

const state = {
  screen: "title", missionIndex: 0, mission: MISSIONS[0], plane: null,
  rings: [], activeIndex: 0, elapsed: 0, score: 0, combo: 0,
  camera: "chase", toast: null, cargoDrop: null, cargoPending: false,
  cargoResult: null, touchdownSink: 0, centreline: 0, endTimer: 0,
  best: Number(localStorage.getItem("emberwing-best") || 0), time: 0,
};

function toast(text, seconds = 2.6) {
  state.toast = { text, until: state.time + seconds };
}

function loadMission(index, screen = "title") {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.plane = newPlane(state.mission);
  state.rings = buildRings(state.mission);
  state.activeIndex = 0;
  state.elapsed = 0; state.score = 0; state.combo = 0;
  state.cargoDrop = null; state.cargoResult = null;
  state.cargoPending = Boolean(state.mission.cargo);
  state.touchdownSink = 0; state.centreline = 0; state.endTimer = 0;
  state.screen = screen;
  state.prevRingSide = null;
}

function startSortie() {
  loadMission(state.missionIndex, "flying");
  toast(`${state.mission.short} — follow the amber ring`, 3.2);
  audio.unlock();
}

function objectiveTarget() {
  if (state.activeIndex < state.rings.length) return state.rings[state.activeIndex];
  if (state.cargoPending && state.mission.cargo) {
    const c = state.mission.cargo;
    return { x: c.x, y: terrainHeight(c.x, c.z) + 24, z: c.z };
  }
  return { x: RUNWAY.x, y: 26, z: RUNWAY.z - RUNWAY.length / 2 + 190 };
}

// Gentle autopilot for the title backdrop: chase the next ring, hold height.
function autopilotControls() {
  const target = objectiveTarget();
  const plane = state.plane;
  const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  const turn = wrapAngle(bearing - plane.heading);
  return {
    roll: clamp(turn * 1.5, -0.62, 0.62),
    pitch: clamp((target.y - plane.y) / 260, -0.24, 0.24),
    rudder: 0, throttleDelta: plane.speed < 118 ? 0.4 : plane.speed > 138 ? -0.4 : 0,
    brake: false,
  };
}

function checkRingPass() {
  const ring = state.rings[state.activeIndex];
  if (!ring) return;
  const plane = state.plane;
  const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
  const dx = plane.x - ring.x, dy = plane.y - ring.y, dz = plane.z - ring.z;
  const side = dx * nx + dz * nz;
  if (state.prevRingSide !== null && state.prevRingSide < 0 && side >= 0) {
    const radialX = dx - side * nx, radialZ = dz - side * nz;
    const radial = Math.hypot(radialX, dy, radialZ);
    if (radial <= ring.radius) {
      ring.passed = true;
      state.combo += 1;
      const centreBonus = Math.round(260 * (1 - radial / ring.radius));
      const gained = 500 + centreBonus + (state.combo - 1) * 60;
      state.score += gained;
      audio.ring(state.combo);
      toast(radial < ring.radius * 0.34
        ? `Dead centre through ring ${ring.index + 1}  +${gained}`
        : `Ring ${ring.index + 1} clean  +${gained}`);
      state.activeIndex += 1;
      state.prevRingSide = null;
      if (state.activeIndex >= state.rings.length) {
        toast(state.cargoPending ? "Rings done — drop the crate on the ✚" : "Rings done — bring her home to runway 36", 3.6);
      }
      return;
    }
    if (radial <= ring.radius * 1.9) {
      state.combo = 0;
      toast(`Clipped the edge of ring ${ring.index + 1} — circle back through it`);
    }
  }
  state.prevRingSide = side;
}

function dropCargo() {
  const plane = state.plane;
  if (!plane.cargoAboard || state.cargoDrop) return;
  plane.cargoAboard = false;
  state.cargoDrop = {
    x: plane.x, y: plane.y - 5, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed * 0.514,
    vz: Math.cos(plane.heading) * plane.speed * 0.514, vy: plane.vertical,
  };
  toast("Crate away — watch it fall");
}

function stepCargo(dt) {
  const drop = state.cargoDrop;
  if (!drop) return;
  drop.vy -= 9.81 * dt;
  drop.vx *= (1 - dt * 0.32); drop.vz *= (1 - dt * 0.32);
  drop.x += drop.vx * dt; drop.y += drop.vy * dt; drop.z += drop.vz * dt;
  const ground = terrainHeight(drop.x, drop.z);
  if (drop.y <= ground + 2) {
    const target = state.mission.cargo;
    const dist = Math.hypot(drop.x - target.x, drop.z - target.z);
    const gained = dist <= target.radius ? Math.round(850 * (1 - dist / (target.radius * 1.6))) : 0;
    state.score += gained;
    state.cargoResult = { dist: Math.round(dist), gained };
    state.cargoPending = false;
    state.cargoDrop = null;
    audio.cargo();
    toast(gained ? `Medicine delivered, ${Math.round(dist)} m from the cross  +${gained}`
      : `Crate down ${Math.round(dist)} m wide of the target`);
  }
}

function finishSortie() {
  const plane = state.plane;
  if (!plane.crashed) {
    const timeBonus = Math.max(0, Math.round((state.mission.par - state.elapsed) * 6));
    state.score += timeBonus + Math.round(plane.fuel * 4) + Math.round(plane.hull * 3);
    state.timeBonus = timeBonus;
  } else state.timeBonus = 0;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem("emberwing-best", String(state.best));
  }
  state.screen = "debrief";
  if (!plane.crashed) audio.fanfare();
}

function handleEvents(events) {
  for (const event of events) {
    if (event === "stall") { audio.warning(); toast("Stall! Lower the nose and add power"); }
    if (event === "bounce") { audio.thud(false); toast("That bounce cost some hull — climb away"); }
    if (event === "crash") { audio.thud(true); toast("Down hard. The valley is unforgiving"); }
    if (event === "landed") toast("Rolling out on runway 36");
  }
}

function update(dt) {
  state.time += dt;
  const plane = state.plane;
  if (state.screen === "title") {
    stepFlight(plane, autopilotControls(), dt, state.mission.wind * 0.4);
    if (plane.y < terrainHeight(plane.x, plane.z) + 190) plane.y += dt * 26;
    checkRingPassTitle();
    audio.update(plane, false);
    return;
  }
  if (state.screen !== "flying") { audio.update(plane, false); return; }
  state.elapsed += dt;
  const wasGrounded = plane.grounded;
  const sinkBefore = plane.vertical;
  const events = stepFlight(plane, input.controls(), dt, state.mission.wind);
  if (!wasGrounded && plane.grounded && !plane.crashed) {
    state.touchdownSink = sinkBefore;
    state.centreline = plane.x - RUNWAY.x;
    audio.thud(Math.abs(sinkBefore) > 4);
  }
  handleEvents(events);
  checkRingPass();
  stepCargo(dt);
  audio.update(plane, true);
  if (plane.landed || plane.crashed) {
    state.endTimer += dt;
    if (state.endTimer > 1.35) finishSortie();
  }
}

// On the title screen rings light up as the demo pilot threads them, then reset.
function checkRingPassTitle() {
  const before = state.activeIndex;
  checkRingPass();
  if (state.activeIndex >= state.rings.length) {
    const keep = state.missionIndex;
    loadMission(keep, "title");
  }
  void before;
}

function drawCargoDrop(ctx2, cam) {
  const drop = state.cargoDrop;
  if (!drop) return;
  const p = projectForDrop(cam, drop);
  if (!p) return;
  const s = clamp(p.scale * 7, 4, 30);
  ctx2.fillStyle = "#8a6844"; ctx2.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  ctx2.strokeStyle = "#f6ead0"; ctx2.lineWidth = 2;
  ctx2.beginPath();
  ctx2.moveTo(p.x - s / 2, p.y); ctx2.lineTo(p.x + s / 2, p.y);
  ctx2.moveTo(p.x, p.y - s / 2); ctx2.lineTo(p.x, p.y + s / 2); ctx2.stroke();
  ctx2.fillStyle = "rgba(246,234,208,0.85)";
  ctx2.beginPath(); ctx2.ellipse(p.x, p.y - s * 0.95, s * 0.95, s * 0.34, 0, 0, Math.PI * 2); ctx2.fill();
}

function projectForDrop(cam, drop) {
  const dx = drop.x - cam.x, dy = drop.y - cam.y, dz = drop.z - cam.z;
  const cz = dx * cam.fx + dz * cam.fz;
  if (cz < 6) return null;
  const cx = dx * cam.rx + dz * cam.rz;
  return { x: VIEW.width / 2 + cx / cz * VIEW.focal, y: VIEW.height / 2 - dy / cz * VIEW.focal, scale: VIEW.focal / cz };
}

function drawTitle() {
  ctx.fillStyle = "rgba(13,24,34,0.42)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 54, 64, 560, 592, 22);
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.amber;
  ctx.font = "bold 21px Georgia";
  ctx.fillText("✉  THE VALLEY POST PRESENTS", 92, 118);
  ctx.fillStyle = PALETTE.paper;
  ctx.font = "bold 64px Georgia";
  ctx.fillText("Emberwing", 90, 184);
  ctx.fillText("Courier", 90, 250);
  ctx.font = "italic 21px Georgia";
  ctx.fillStyle = "rgba(246,234,208,0.88)";
  wrapText("Thread the lantern rings over the river, mind your fuel and the crosswind, and land the mail on runway 36.", 92, 292, 480, 29);
  MISSIONS.forEach((mission, i) => {
    const y = 372 + i * 76;
    const selected = i === state.missionIndex;
    ctx.fillStyle = selected ? "rgba(255,184,77,0.92)" : "rgba(246,234,208,0.10)";
    ctx.strokeStyle = selected ? "#fff3d6" : PALETTE.panelLine;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    ctx.beginPath(); ctx.roundRect(92, y, 484, 64, 13); ctx.fill(); ctx.stroke();
    ctx.fillStyle = selected ? PALETTE.ink : PALETTE.paper;
    ctx.font = "bold 22px Georgia";
    ctx.fillText(mission.name, 116, y + 29);
    ctx.font = "16px Georgia";
    ctx.fillStyle = selected ? "rgba(23,34,43,0.82)" : "rgba(246,234,208,0.78)";
    ctx.fillText(`${mission.rings.length} rings · wind ${mission.wind} kt · fuel ${mission.fuel} gal${mission.cargo ? " · cargo drop" : ""}`, 116, y + 52);
  });
  ctx.fillStyle = PALETTE.paper;
  ctx.font = "bold 21px Georgia";
  ctx.fillText("Press 1–3 to choose · ENTER to fly", 92, 624);
  if (state.best) {
    ctx.font = "17px Georgia"; ctx.fillStyle = PALETTE.amber;
    ctx.fillText(`Best sortie so far: ✦ ${state.best}`, 92, 652);
  }
  // Controls card, lower right, clear of the aircraft.
  panel(ctx, 852, 468, 374, 188, 16);
  ctx.fillStyle = PALETTE.amber; ctx.font = "bold 17px Georgia";
  ctx.fillText("CONTROLS", 880, 500);
  ctx.fillStyle = PALETTE.paper; ctx.font = "17px Georgia";
  ["↑ ↓  pitch (stick)      ← →  roll", "W / S  throttle · Space  brake",
   "F flaps · G gear · X drop cargo", "C camera · M mute · P pause",
   "Drag the mouse to steer"].forEach((line, i) => ctx.fillText(line, 880, 532 + i * 26));
}

function wrapText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, x, yy); line = word; yy += lineHeight;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

function drawDebrief() {
  const plane = state.plane;
  const grade = landingGrade(plane, state.touchdownSink, state.centreline);
  panel(ctx, 704, 70, 500, 566, 22);
  ctx.textAlign = "left";
  ctx.fillStyle = PALETTE.amber; ctx.font = "bold 19px Georgia";
  ctx.fillText(plane.crashed ? "SORTIE LOST" : "MAIL DELIVERED", 746, 122);
  ctx.fillStyle = PALETTE.paper; ctx.font = "bold 52px Georgia";
  ctx.fillText(grade.word, 744, 182);
  ctx.font = "italic 19px Georgia"; ctx.fillStyle = "rgba(246,234,208,0.88)";
  wrapText(grade.note, 746, 218, 414, 27);
  const ringsDone = state.rings.filter((r) => r.passed).length;
  const mm = String(Math.floor(state.elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(state.elapsed % 60)).padStart(2, "0");
  const rows = [
    ["Lantern rings", `${ringsDone} / ${state.rings.length}`],
    ["Sortie time", `${mm}:${ss}  (par ${Math.floor(state.mission.par / 60)}:${String(state.mission.par % 60).padStart(2, "0")})`],
    ["Touchdown sink", plane.crashed ? "—" : `${Math.abs(Math.round(state.touchdownSink * 196.85))} ft/min`],
    ["Centreline offset", plane.crashed ? "—" : `${Math.abs(Math.round(state.centreline))} m`],
    ["Fuel remaining", `${Math.round(plane.fuel)} gal`],
    ["Hull", `${Math.round(plane.hull)}%`],
  ];
  if (state.cargoResult) rows.push(["Cargo drop", `${state.cargoResult.dist} m from the cross`]);
  rows.forEach(([k, v], i) => {
    const y = 292 + i * 36;
    ctx.font = "18px Georgia"; ctx.fillStyle = "rgba(246,234,208,0.78)";
    ctx.fillText(k, 746, y);
    ctx.font = "bold 19px Georgia"; ctx.fillStyle = PALETTE.paper; ctx.textAlign = "right";
    ctx.fillText(v, 1162, y); ctx.textAlign = "left";
  });
  const scoreY = 292 + rows.length * 36 + 30;
  ctx.strokeStyle = PALETTE.panelLine; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(746, scoreY - 34); ctx.lineTo(1162, scoreY - 34); ctx.stroke();
  ctx.font = "bold 24px Georgia"; ctx.fillStyle = PALETTE.amber;
  ctx.fillText(`Score  ✦ ${state.score}`, 746, scoreY);
  ctx.font = "17px Georgia"; ctx.fillStyle = "rgba(246,234,208,0.85)"; ctx.textAlign = "right";
  ctx.fillText(`best ✦ ${state.best}`, 1162, scoreY); ctx.textAlign = "left";
  ctx.font = "bold 20px Georgia"; ctx.fillStyle = PALETTE.paper;
  ctx.fillText("ENTER fly again · 1–3 change sortie", 746, scoreY + 46);
}

function drawPaused() {
  ctx.fillStyle = "rgba(13,24,34,0.55)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 250, 252, 500, 216, 20);
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.paper; ctx.font = "bold 46px Georgia";
  ctx.fillText("Holding pattern", VIEW.width / 2, 330);
  ctx.font = "20px Georgia"; ctx.fillStyle = "rgba(246,234,208,0.88)";
  ctx.fillText("P resume · R restart sortie · C camera", VIEW.width / 2, 382);
  ctx.fillText("↑↓ pitch · ←→ roll · W/S throttle", VIEW.width / 2, 416);
}

function draw() {
  const plane = state.plane;
  const cam = makeCamera(plane, state.camera, state.time);
  ctx.save();
  if (plane.shake > 0.02) {
    ctx.translate((Math.random() - 0.5) * plane.shake * 9, (Math.random() - 0.5) * plane.shake * 9);
  }
  const sky = drawSky(ctx, cam, state.mission.sky);
  drawTerrain(ctx, cam, sky);
  drawRunway(ctx, cam, state.time);
  if (state.cargoPending) drawCargoTarget(ctx, cam, state.mission.cargo, state.time);
  drawTreesAndVillages(ctx, cam, sky, state.time);
  drawRings(ctx, cam, state.rings, state.activeIndex, state.time);
  drawClouds(ctx, cam, state.mission.sky);
  drawCargoDrop(ctx, cam);
  drawPlaneShadow(ctx, cam, plane);
  drawAircraft(ctx, plane, state.camera, state.time);
  ctx.restore();

  if (state.screen !== "title") {
    drawMissionCard(ctx, state);
    drawCompass(ctx, plane);
    drawHorizon(ctx, plane);
    if (state.screen !== "debrief") {
      drawMinimap(ctx, plane, state.rings, state.activeIndex, state.mission);
      drawTapes(ctx, plane);
      drawGauges(ctx, plane, state.mission);
    }
    if (state.screen === "flying") {
      drawObjectiveMarker(ctx, cam, objectiveTarget(), plane);
      drawControlsHint(ctx);
    }
    drawWarnings(ctx, plane, state, state.time);
  }
  if (state.screen === "title") drawTitle();
  if (state.screen === "debrief") drawDebrief();
  if (state.screen === "paused") drawPaused();
}

const input = makeInput(canvas, (code) => {
  audio.unlock();
  if (code === "Digit1" || code === "Digit2" || code === "Digit3") {
    const index = Number(code.slice(-1)) - 1;
    if (state.screen === "title") loadMission(index, "title");
    else { state.missionIndex = index; startSortie(); }
    return;
  }
  if (code === "Enter") {
    if (state.screen === "title" || state.screen === "debrief") startSortie();
    return;
  }
  if (code === "KeyR" && state.screen !== "title") { startSortie(); return; }
  if (code === "KeyP") {
    if (state.screen === "flying") state.screen = "paused";
    else if (state.screen === "paused") state.screen = "flying";
    return;
  }
  if (code === "KeyC") {
    state.camera = state.camera === "chase" ? "cockpit" : "chase";
    toast(state.camera === "cockpit" ? "Cockpit view" : "Chase view", 1.4);
    return;
  }
  if (code === "KeyM") { toast(audio.toggleMute() ? "Sound off" : "Sound on", 1.4); return; }
  if (state.screen !== "flying") return;
  const plane = state.plane;
  if (code === "KeyF") { plane.flaps = !plane.flaps; toast(plane.flaps ? "Flaps down — slower, draggier" : "Flaps up", 1.6); }
  if (code === "KeyG") { plane.gear = !plane.gear; toast(plane.gear ? "Gear down" : "Gear up — mind the landing", 1.6); }
  if (code === "KeyL") plane.lights = !plane.lights;
  if (code === "KeyX") dropCargo();
  if (code === "ThrottleUp") plane.throttle = clamp(plane.throttle + 0.08, 0, 1);
  if (code === "ThrottleDown") plane.throttle = clamp(plane.throttle - 0.08, 0, 1);
});

// Screenshot presets (?shot=cover|title|landing|debrief): real game states,
// posed so the maker can photograph the game as players see it.
function poseForShot(name) {
  if (name === "title") { loadMission(0, "title"); return; }
  if (name === "cover") {
    loadMission(0, "flying");
    const ring = state.rings[0];
    state.plane.x = -485; state.plane.z = -1405; state.plane.y = 462;
    state.plane.heading = Math.atan2(ring.x - state.plane.x, ring.z - state.plane.z);
    state.plane.roll = 0.2; state.plane.pitch = 0.04;
    state.plane.speed = 128; state.plane.throttle = 0.72; state.plane.fuel = 94;
    state.elapsed = 18; state.score = 0; state.combo = 0;
    toast("Dawn Mail Run — thread ring 1 over the river", 99);
    return;
  }
  if (name === "landing") {
    loadMission(2, "flying");
    state.rings.forEach((r) => { r.passed = true; });
    state.activeIndex = state.rings.length;
    Object.assign(state.plane, {
      x: 158, y: 152, z: -905, heading: -0.17, pitch: -0.055, roll: -0.1,
      speed: 88, throttle: 0.34, fuel: 31, flaps: true, gear: true, vertical: -3.4,
    });
    state.elapsed = 171; state.score = 3980;
    toast("Final approach — runway 36, gear down", 99);
    return;
  }
  if (name === "debrief") {
    loadMission(1, "debrief");
    state.rings.forEach((r) => { r.passed = true; });
    state.activeIndex = state.rings.length;
    state.cargoPending = false;
    state.cargoResult = { dist: 38, gained: 729 };
    Object.assign(state.plane, {
      x: 5, y: 3.2, z: -170, heading: 0.01, pitch: 0, roll: 0,
      speed: 0, throttle: 0, fuel: 36, hull: 96, grounded: true, landed: true,
    });
    state.elapsed = 158; state.score = 5120; state.best = Math.max(state.best, 5120);
    state.touchdownSink = -2.1; state.centreline = 5;
  }
}

loadMission(0, "title");
if (shot) poseForShot(shot);
window.__emberwing = state;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  else state.time += dt;
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
