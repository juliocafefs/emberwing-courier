// Instruments and panels: compass tape, speed and altitude tapes,
// artificial horizon, engine gauges, minimap, objective marker and screens.

import { VIEW, PALETTE, RUNWAY } from "./config.js";
import { clamp, headingDegrees, terrainHeight } from "./world.js";
import { project } from "./render.js";

const FONT = "Georgia, serif";

export function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill(); ctx.stroke();
}

function label(ctx, text, x, y, size = 15, colour = PALETTE.paper, align = "left", bold = false) {
  ctx.fillStyle = colour;
  ctx.font = `${bold ? "bold " : ""}${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

export function drawCompass(ctx, plane) {
  const cx = VIEW.width / 2, w = 430, h = 44;
  panel(ctx, cx - w / 2, 16, w, h, 10);
  const deg = headingDegrees(plane.heading);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2 + 4, 20, w - 8, h - 8, 8); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const heading = ((Math.round((deg + d) / 5) * 5) % 360 + 360) % 360;
    const x = cx + (heading - deg > 180 ? heading - deg - 360 : heading - deg < -180 ? heading - deg + 360 : heading - deg) * 3.1;
    if (x < cx - w / 2 + 12 || x > cx + w / 2 - 12) continue;
    const major = heading % 45 === 0;
    ctx.strokeStyle = major ? PALETTE.amber : "rgba(246,234,208,0.55)";
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, 48); ctx.lineTo(x, major ? 34 : 41); ctx.stroke();
    if (major) label(ctx, names[heading], x, 32, 17, PALETTE.paper, "center", true);
    else if (heading % 30 === 0) label(ctx, String(heading / 10).padStart(2, "0"), x, 32, 12, "rgba(246,234,208,0.75)", "center");
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath(); ctx.moveTo(cx - 8, 58); ctx.lineTo(cx + 8, 58); ctx.lineTo(cx, 48); ctx.closePath(); ctx.fill();
  label(ctx, `${String(Math.round(deg)).padStart(3, "0")}°`, cx, 80, 17, PALETTE.paper, "center", true);
}

function tape(ctx, x, y, h, value, step, format, title, dangerBelow = null) {
  panel(ctx, x, y, 86, h, 12);
  label(ctx, title, x + 43, y + 22, 13, PALETTE.amber, "center", true);
  const cy = y + h / 2 + 8;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 5, y + 28, 76, h - 36, 8); ctx.clip();
  const first = Math.floor((value - step * 4) / step) * step;
  for (let v = first; v <= value + step * 4; v += step) {
    if (v < 0) continue;
    const yy = cy - (v - value) * (h / (step * 7));
    ctx.strokeStyle = dangerBelow !== null && v < dangerBelow ? PALETTE.bad : "rgba(246,234,208,0.6)";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 12, yy); ctx.lineTo(x + 30, yy); ctx.stroke();
    label(ctx, format(v), x + 76, yy + 5, 15, PALETTE.paper, "right");
  }
  ctx.restore();
  ctx.fillStyle = "rgba(255,184,77,0.92)";
  ctx.beginPath(); ctx.roundRect(x + 8, cy - 17, 70, 34, 7); ctx.fill();
  label(ctx, format(Math.round(value)), x + 43, cy + 7, 21, PALETTE.ink, "center", true);
}

export function drawTapes(ctx, plane) {
  tape(ctx, 22, 196, 300, plane.speed, 20, (v) => String(v), "KNOTS", 63);
  const altitudeFt = Math.max(0, (plane.y - terrainHeight(plane.x, plane.z)) * 3.281);
  tape(ctx, VIEW.width - 108, 196, 300, altitudeFt, 200, (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v), "ALT FT");
}

export function drawHorizon(ctx, plane) {
  const cx = 112, cy = 620, r = 60;
  panel(ctx, 22, 522, 180, 180, 16);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * 130;
  ctx.fillStyle = "#5d9ec4"; ctx.fillRect(-r - 30, -r - 30 + pitchPx, (r + 30) * 2, r + 30);
  ctx.fillStyle = "#8a6844"; ctx.fillRect(-r - 30, pitchPx, (r + 30) * 2, r + 30);
  ctx.strokeStyle = "#fff3d6"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r - 20, pitchPx); ctx.lineTo(r + 20, pitchPx); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,243,214,0.75)";
  for (const d of [-20, -10, 10, 20]) {
    const yy = pitchPx - d * 2.3, w = d % 20 === 0 ? 34 : 22;
    ctx.beginPath(); ctx.moveTo(-w, yy); ctx.lineTo(w, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 46, cy); ctx.lineTo(cx - 14, cy); ctx.lineTo(cx - 14, cy + 10);
  ctx.moveTo(cx + 46, cy); ctx.lineTo(cx + 14, cy); ctx.lineTo(cx + 14, cy + 10);
  ctx.stroke();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  label(ctx, "ATTITUDE", cx, 545, 12, PALETTE.amber, "center", true);
}

function bar(ctx, x, y, w, frac, colour, title, value) {
  label(ctx, title, x, y - 6, 13, PALETTE.amber, "left", true);
  label(ctx, value, x + w, y - 6, 14, PALETTE.paper, "right", true);
  ctx.fillStyle = "rgba(246,234,208,0.18)";
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, w * clamp(frac, 0, 1), 13, 6); ctx.fill(); }
}

export function drawGauges(ctx, plane, mission) {
  const x = VIEW.width - 282, y = 522;
  panel(ctx, x, y, 260, 180, 16);
  label(ctx, "EMBERWING", x + 24, y + 28, 14, PALETTE.amber, "left", true);
  const fpm = Math.round(plane.vertical * 196.85 / 50) * 50;
  label(ctx, `VS ${fpm > 0 ? "+" : ""}${fpm} fpm`, x + 236, y + 28, 14,
    fpm < -650 ? PALETTE.bad : PALETTE.paper, "right", true);
  bar(ctx, x + 24, y + 58, 212, plane.throttle, PALETTE.amber, "THROTTLE", `${Math.round(plane.throttle * 100)}%`);
  const fuelFrac = plane.fuel / mission.fuel;
  bar(ctx, x + 24, y + 102, 212, fuelFrac, fuelFrac < 0.22 ? PALETTE.bad : PALETTE.teal,
    "FUEL", `${Math.round(plane.fuel)} gal`);
  bar(ctx, x + 24, y + 146, 212, plane.hull / 100, plane.hull < 40 ? PALETTE.bad : PALETTE.good,
    "HULL", `${Math.round(plane.hull)}%`);
  // Gear and flap lamps.
  const lamp = (lx, on, text) => {
    ctx.fillStyle = on ? PALETTE.good : "rgba(246,234,208,0.22)";
    ctx.beginPath(); ctx.arc(lx, y + 166, 6, 0, Math.PI * 2); ctx.fill();
    label(ctx, text, lx + 11, y + 171, 12, PALETTE.paper);
  };
  lamp(x + 28, plane.gear, "GEAR");
  lamp(x + 104, plane.flaps, "FLAPS");
  lamp(x + 186, plane.lights, "LAMPS");
}

export function drawMinimap(ctx, plane, rings, activeIndex, mission) {
  const cx = VIEW.width - 118, cy = 118, r = 82;
  panel(ctx, cx - r - 12, 16, (r + 12) * 2, 204, 16);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "#24404e"; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const scale = r / 2400;
  const mx = (x) => cx + (x - plane.x) * scale;
  const my = (z) => cy - (z - plane.z) * scale;
  // River ribbon and runway strip.
  ctx.strokeStyle = "rgba(94,180,214,0.8)"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath();
  for (let z = -2400; z <= 2400; z += 200) {
    const px = mx(210 * Math.sin(z * 0.00145) + 90 * Math.sin(z * 0.00062 + 1.7));
    const py = my(z);
    z === -2400 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = "#e8e2cc";
  ctx.fillRect(mx(RUNWAY.x) - 3, my(RUNWAY.length / 2), 6, RUNWAY.length * scale);
  label(ctx, RUNWAY.name, mx(RUNWAY.x) + 9, my(0) + 4, 12, PALETTE.paper);
  if (mission.cargo) {
    ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(mx(mission.cargo.x), my(mission.cargo.z), mission.cargo.radius * scale, 0, Math.PI * 2); ctx.stroke();
  }
  rings.forEach((ring, i) => {
    ctx.fillStyle = ring.passed ? PALETTE.teal : i === activeIndex ? PALETTE.amber : "rgba(246,234,208,0.65)";
    ctx.beginPath(); ctx.arc(mx(ring.x), my(ring.z), i === activeIndex ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    label(ctx, String(i + 1), mx(ring.x), my(ring.z) + 4, 10, PALETTE.ink, "center", true);
  });
  // Aircraft arrow, north-up.
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(plane.heading);
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  label(ctx, "N", cx, 34, 15, PALETTE.amber, "center", true);
}

export function drawMissionCard(ctx, state) {
  const { mission, rings, activeIndex, elapsed, score } = state;
  panel(ctx, 22, 16, 318, 150, 16);
  label(ctx, mission.name.toUpperCase(), 42, 46, 19, PALETTE.amber, "left", true);
  const done = rings.filter((r) => r.passed).length;
  const objective = activeIndex < rings.length
    ? `Ring ${activeIndex + 1} of ${rings.length}`
    : state.cargoPending ? "Drop the crate on the ✚ target"
    : "Land on runway 36";
  label(ctx, objective, 42, 78, 24, PALETTE.paper, "left", true);
  // Ring pips.
  rings.forEach((ring, i) => {
    ctx.fillStyle = ring.passed ? PALETTE.teal : i === activeIndex ? PALETTE.amber : "rgba(246,234,208,0.28)";
    ctx.beginPath(); ctx.arc(52 + i * 30, 104, 10, 0, Math.PI * 2); ctx.fill();
    label(ctx, ring.passed ? "✓" : String(i + 1), 52 + i * 30, 109, 12, PALETTE.ink, "center", true);
  });
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(elapsed % 60)).padStart(2, "0");
  label(ctx, `⏱ ${mm}:${ss}   par ${Math.floor(mission.par / 60)}:${String(mission.par % 60).padStart(2, "0")}`,
    42, 142, 16, "rgba(246,234,208,0.85)");
  label(ctx, `✦ ${score}`, 320, 142, 18, PALETTE.amber, "right", true);
  void done;
}

export function drawObjectiveMarker(ctx, cam, target, plane) {
  if (!target) return;
  const p = project(cam, target.x, target.y, target.z);
  const dist = Math.round(Math.hypot(target.x - plane.x, target.y - plane.y, target.z - plane.z));
  let x, y, offscreen = false;
  if (p && p.x > 70 && p.x < VIEW.width - 70 && p.y > 90 && p.y < VIEW.height - 90) {
    x = p.x; y = p.y - clamp(p.scale * 60, 34, 90);
  } else {
    offscreen = true;
    const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
    const rel = Math.atan2(Math.sin(bearing - plane.heading), Math.cos(bearing - plane.heading));
    x = clamp(VIEW.width / 2 + Math.tan(clamp(rel, -1.15, 1.15)) * 520, 90, VIEW.width - 90);
    y = target.y > plane.y ? 118 : VIEW.height - 150;
  }
  ctx.save();
  ctx.translate(x, y); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "rgba(255,184,77,0.92)";
  ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-13, -13, 26, 26, 5); ctx.fill(); ctx.stroke();
  ctx.restore();
  label(ctx, `${dist} m`, x, y + 38, 16, "#fff3d6", "center", true);
  if (offscreen) label(ctx, "◂ objective ▸", x, y + 60, 13, "rgba(246,234,208,0.8)", "center");
}

export function drawWarnings(ctx, plane, state, time) {
  const warnings = [];
  if (plane.stalled) warnings.push(["STALL — nose down, add power", PALETTE.bad]);
  else if (plane.speed < 72 && !plane.grounded) warnings.push(["LOW SPEED", PALETTE.warn]);
  const clearance = plane.y - terrainHeight(plane.x, plane.z);
  if (!plane.grounded && clearance < 90 && plane.vertical < -7) warnings.push(["SINK RATE — pull up", PALETTE.bad]);
  else if (!plane.grounded && clearance < 55 && state.screen === "flying") warnings.push(["TERRAIN", PALETTE.warn]);
  if (plane.fuel < 14) warnings.push([plane.fuel <= 0 ? "FUEL EXHAUSTED" : "LOW FUEL", PALETTE.bad]);
  if (!plane.gear && clearance < 260 && state.activeIndex >= state.rings.length) warnings.push(["GEAR UP — press G", PALETTE.warn]);
  warnings.slice(0, 2).forEach(([text, colour], i) => {
    if (Math.sin(time * 7) < -0.55 && colour === PALETTE.bad) return;
    const w = 470, x = VIEW.width / 2 - w / 2, y = 104 + i * 48;
    ctx.fillStyle = "rgba(60,18,14,0.78)";
    ctx.strokeStyle = colour; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, w, 40, 10); ctx.fill(); ctx.stroke();
    label(ctx, `⚠ ${text}`, VIEW.width / 2, y + 27, 19, colour, "center", true);
  });
  if (state.toast && state.toast.until > time) {
    const w = Math.min(620, 30 + state.toast.text.length * 11);
    panel(ctx, VIEW.width / 2 - w / 2, VIEW.height - 196, w, 46, 12);
    label(ctx, state.toast.text, VIEW.width / 2, VIEW.height - 166, 20, PALETTE.paper, "center", true);
  }
}

export function drawControlsHint(ctx) {
  panel(ctx, VIEW.width / 2 - 330, VIEW.height - 52, 660, 38, 10);
  label(ctx, "↑↓ pitch · ←→ roll · W/S throttle · F flaps · G gear · C camera · P pause",
    VIEW.width / 2, VIEW.height - 27, 16, "rgba(246,234,208,0.9)", "center");
}
