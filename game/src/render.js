// Chase and cockpit rendering: projected terrain mesh, river, runway,
// target rings, villages, clouds and the Emberwing herself.

import { VIEW, SKIES, RUNWAY } from "./config.js";
import { clamp, lerp, terrainHeight, groundColour, riverX, hash2, CLOUDS, VILLAGES, wrapNear, wrapAngle } from "./world.js";

export function makeCamera(plane, mode, time) {
  const back = mode === "cockpit" ? 2 : 34;
  const up = mode === "cockpit" ? 3.4 : 11.5;
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  return {
    x: plane.x - fx * back, y: plane.y + up, z: plane.z - fz * back,
    heading: plane.heading, pitch: plane.pitch * 0.62 - 0.045,
    roll: plane.roll * (mode === "cockpit" ? 0.92 : 0.55),
    fx, fz, rx: Math.cos(plane.heading), rz: -Math.sin(plane.heading), time,
  };
}

// Project a world point; returns null when behind the camera.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cx = dx * cam.rx + dz * cam.rz;
  const cz0 = dx * cam.fx + dz * cam.fz;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const cy = dy * cp - cz0 * sp;
  const cz = dy * sp + cz0 * cp;
  if (cz < 6) return null;
  let sx = cx / cz * VIEW.focal;
  let sy = -cy / cz * VIEW.focal;
  const cr = Math.cos(-cam.roll), sr = Math.sin(-cam.roll);
  const rx = sx * cr - sy * sr, ry = sx * sr + sy * cr;
  return { x: VIEW.width / 2 + rx, y: VIEW.height / 2 + ry, depth: cz, scale: VIEW.focal / cz };
}

function fogged(rgb, depth, sky) {
  const t = clamp((depth - 700) / 2300, 0, 0.82);
  return `rgb(${rgb.map((v, i) => Math.round(lerp(v, sky.fog[i], t))).join(",")})`;
}

export function drawSky(ctx, cam, skyName) {
  const sky = SKIES[skyName];
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, sky.top); grad.addColorStop(0.52, sky.mid); grad.addColorStop(0.78, sky.low);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Sun sits in the west; it slides across the canopy as you turn.
  const sunBearing = wrapAngle(-1.15 - cam.heading);
  const sunX = VIEW.width / 2 + Math.tan(clamp(sunBearing, -1.2, 1.2)) * VIEW.focal;
  const sunY = VIEW.height * (skyName === "day" ? 0.16 : 0.34) + cam.pitch * 420;
  if (Math.abs(sunBearing) < 1.25) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 260);
    glow.addColorStop(0, "rgba(255,244,200,0.95)");
    glow.addColorStop(0.18, "rgba(255,205,120,0.55)");
    glow.addColorStop(1, "rgba(255,180,90,0)");
    ctx.fillStyle = glow; ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
  }
  if (skyName === "dusk") {
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (let i = 0; i < 90; i++) {
      const sx = hash2(i, 41) * VIEW.width, sy = hash2(i, 43) * VIEW.height * 0.42;
      ctx.globalAlpha = 0.25 + hash2(i, 47) * 0.65;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  return sky;
}

export function drawTerrain(ctx, cam, sky) {
  const horizonY = VIEW.height / 2 + Math.tan(cam.pitch) * VIEW.focal;
  const groundFill = ctx.createLinearGradient(0, horizonY, 0, VIEW.height);
  groundFill.addColorStop(0, fogged([116, 168, 92], 1500, sky));
  groundFill.addColorStop(1, fogged([84, 138, 76], 200, sky));
  ctx.fillStyle = groundFill;
  ctx.fillRect(0, Math.max(0, horizonY), VIEW.width, VIEW.height);
  const step = 130, range = 2080;
  const baseX = Math.round(cam.x / step) * step;
  const baseZ = Math.round(cam.z / step) * step;
  const quads = [];
  for (let gz = -range; gz < range; gz += step) {
    for (let gx = -range; gx < range; gx += step) {
      const x = baseX + gx, z = baseZ + gz;
      const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
      const pts = [], heights = [];
      let ok = true, depth = 0;
      for (const [cx, cz] of corners) {
        const h = terrainHeight(cx, cz); heights.push(h);
        const p = project(cam, cx, h, cz);
        if (!p) { ok = false; break; }
        pts.push(p); depth += p.depth / 4;
      }
      if (!ok || depth > 3300) continue;
      // Skip quads entirely off-screen to keep the mesh cheap.
      if (pts.every((p) => p.x < -260) || pts.every((p) => p.x > VIEW.width + 260)
        || pts.every((p) => p.y < -260) || pts.every((p) => p.y > VIEW.height + 260)) continue;
      const hAvg = heights.reduce((a, b) => a + b, 0) / 4;
      const slope = (Math.max(...heights) - Math.min(...heights)) / step;
      quads.push({ pts, depth, colour: groundColour(x + step / 2, z + step / 2, hAvg, slope) });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    ctx.fillStyle = fogged(q.colour, q.depth, sky);
    ctx.beginPath();
    ctx.moveTo(q.pts[0].x, q.pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q.pts[i].x, q.pts[i].y);
    ctx.closePath(); ctx.fill();
  }
  drawRiverGlints(ctx, cam);
}

function drawRiverGlints(ctx, cam) {
  ctx.strokeStyle = "rgba(220,245,255,0.5)";
  ctx.lineCap = "round";
  for (let z = Math.floor((cam.z - 1800) / 160) * 160; z < cam.z + 2000; z += 160) {
    const a = project(cam, riverX(z), terrainHeight(riverX(z), z) + 2, z);
    const b = project(cam, riverX(z + 160), terrainHeight(riverX(z + 160), z + 160) + 2, z + 160);
    if (!a || !b) continue;
    ctx.lineWidth = clamp(a.scale * 7, 1, 15);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
}

export function drawTreesAndVillages(ctx, cam, sky, time) {
  const items = [];
  const cell = 150;
  const bx = Math.floor(cam.x / cell), bz = Math.floor(cam.z / cell);
  for (let gz = bz - 11; gz <= bz + 11; gz++) {
    for (let gx = bx - 11; gx <= bx + 11; gx++) {
      if (hash2(gx, gz) < 0.42) continue;
      const x = gx * cell + hash2(gx, gz + 9) * cell;
      const z = gz * cell + hash2(gx + 5, gz) * cell;
      const h = terrainHeight(x, z);
      if (h < 18 || h > 430 || Math.abs(x) < 150 && Math.abs(z) < 800) continue;
      const p = project(cam, x, h, z);
      if (p && p.depth < 2400) items.push({ kind: "tree", p, h, seed: hash2(gx, gz + 3) });
    }
  }
  for (const v of VILLAGES) {
    const p = project(cam, v.x, terrainHeight(v.x, v.z), v.z);
    if (p && p.depth < 3200) items.push({ kind: "village", p, v });
  }
  items.sort((a, b) => b.p.depth - a.p.depth);
  for (const it of items) {
    if (it.kind === "tree") drawPine(ctx, it.p, it.seed, sky);
    else drawVillage(ctx, cam, it.v, time);
  }
}

function drawPine(ctx, p, seed, sky) {
  const s = clamp(p.scale, 0.02, 2.6);
  const hgt = (26 + seed * 22) * s, wid = hgt * 0.34;
  ctx.fillStyle = fogged([38, 84, 52], p.depth, sky);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - hgt);
  ctx.lineTo(p.x - wid, p.y); ctx.lineTo(p.x + wid, p.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = fogged([52, 110, 64], p.depth, sky);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - hgt * 1.18);
  ctx.lineTo(p.x - wid * 0.66, p.y - hgt * 0.38);
  ctx.lineTo(p.x + wid * 0.66, p.y - hgt * 0.38);
  ctx.closePath(); ctx.fill();
}

function drawVillage(ctx, cam, v, time) {
  for (let i = 0; i < 9; i++) {
    const x = v.x + (hash2(i, v.z) - 0.5) * 260;
    const z = v.z + (hash2(i + 20, v.x) - 0.5) * 260;
    const h = terrainHeight(x, z);
    const p = project(cam, x, h, z);
    if (!p) continue;
    const s = clamp(p.scale, 0.02, 2.2);
    const w = 34 * s, bh = 20 * s;
    ctx.fillStyle = "#e8dcc2"; ctx.fillRect(p.x - w / 2, p.y - bh, w, bh);
    ctx.fillStyle = "#9c4a34";
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.62, p.y - bh); ctx.lineTo(p.x, p.y - bh - 15 * s);
    ctx.lineTo(p.x + w * 0.62, p.y - bh); ctx.closePath(); ctx.fill();
    // Lit windows: the mail is expected.
    ctx.fillStyle = `rgba(255,196,92,${0.75 + 0.25 * Math.sin(time * 2 + i)})`;
    ctx.fillRect(p.x - w * 0.24, p.y - bh * 0.62, Math.max(1.5, 5 * s), Math.max(1.5, 6 * s));
    ctx.fillRect(p.x + w * 0.1, p.y - bh * 0.62, Math.max(1.5, 5 * s), Math.max(1.5, 6 * s));
  }
}

export function drawRunway(ctx, cam, time) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
  const corner = (x, z, y = 1.6) => project(cam, RUNWAY.x + x, y, RUNWAY.z + z);
  const zSouth = Math.max(-hl, Math.min(hl - 10, cam.z - RUNWAY.z + 52));
  const slab = [corner(-hw, zSouth), corner(hw, zSouth), corner(hw, hl), corner(-hw, hl)];
  if (slab.some((p) => !p)) return;
  const poly = (pts, fill) => {
    if (pts.some((p) => !p)) return;
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
  };
  poly([corner(-hw - 16, zSouth - 8), corner(hw + 16, zSouth - 8), corner(hw + 16, hl + 26), corner(-hw - 16, hl + 26)], "#7d9a5e");
  poly(slab, "#39434c");
  // Threshold stripes, centreline dashes and touchdown marks.
  ctx.fillStyle = "#f4f1e4";
  for (let i = -3; i <= 3; i++) {
    const x = i * 8.4;
    poly([corner(x - 2.4, -hl + 14, 2.2), corner(x + 2.4, -hl + 14, 2.2),
      corner(x + 2.4, -hl + 74, 2.2), corner(x - 2.4, -hl + 74, 2.2)], "#f4f1e4");
    poly([corner(x - 2.4, hl - 74, 2.2), corner(x + 2.4, hl - 74, 2.2),
      corner(x + 2.4, hl - 14, 2.2), corner(x - 2.4, hl - 14, 2.2)], "#f4f1e4");
  }
  for (let z = -hl + 120; z < hl - 90; z += 92) {
    poly([corner(-1.7, z, 2.2), corner(1.7, z, 2.2), corner(1.7, z + 46, 2.2), corner(-1.7, z + 46, 2.2)], "#f4f1e4");
  }
  // Edge lights and a simple PAPI pair beside the threshold.
  for (let z = -hl; z <= hl; z += 82) {
    for (const side of [-1, 1]) {
      const p = corner(side * (hw + 7), z, 4);
      if (!p) continue;
      const r = clamp(p.scale * 2.4, 1.2, 6);
      ctx.fillStyle = "rgba(255,205,110,0.35)";
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffd98a";
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  const papi = corner(-hw - 26, -hl + 150, 5);
  if (papi) {
    const r = clamp(papi.scale * 3, 2, 8);
    ["#ffffff", "#ffffff", "#ff5148", "#ff5148"].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(papi.x + i * r * 2.4, papi.y, r, 0, Math.PI * 2); ctx.fill();
    });
  }
  void time;
}

export function drawCargoTarget(ctx, cam, cargo, time) {
  if (!cargo) return;
  const y = terrainHeight(cargo.x, cargo.z) + 3;
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI * 2;
    const p = project(cam, cargo.x + Math.cos(a) * cargo.radius, y, cargo.z + Math.sin(a) * cargo.radius);
    if (!p) return;
    pts.push(p);
  }
  ctx.strokeStyle = `rgba(255,184,77,${0.75 + 0.25 * Math.sin(time * 4)})`;
  ctx.lineWidth = 5; ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.stroke();
  const c = project(cam, cargo.x, y, cargo.z);
  if (c) {
    ctx.fillStyle = "#ffb84d";
    ctx.font = `bold ${clamp(c.scale * 26, 12, 34)}px Georgia`;
    ctx.textAlign = "center"; ctx.fillText("✚", c.x, c.y);
  }
}

export function drawRings(ctx, cam, rings, activeIndex, time) {
  const ordered = [...rings].sort((a, b) => {
    const da = Math.hypot(a.x - cam.x, a.z - cam.z);
    const db = Math.hypot(b.x - cam.x, b.z - cam.z);
    return db - da;
  });
  for (const ring of ordered) {
    const active = ring.index === activeIndex;
    const right = { x: Math.cos(ring.heading), z: -Math.sin(ring.heading) };
    const pts = [];
    let visible = true;
    for (let i = 0; i <= 36; i++) {
      const a = i / 36 * Math.PI * 2;
      const px = ring.x + right.x * Math.cos(a) * ring.radius;
      const pz = ring.z + right.z * Math.cos(a) * ring.radius;
      const py = ring.y + Math.sin(a) * ring.radius;
      const p = project(cam, px, py, pz);
      if (!p) { visible = false; break; }
      pts.push(p);
    }
    if (!visible) continue;
    const centre = project(cam, ring.x, ring.y, ring.z);
    const depth = centre ? centre.depth : 999;
    const tube = clamp(VIEW.focal / depth * 3.4, 1.6, 13);
    const colour = ring.passed ? "46,196,182" : active ? "255,164,60" : "240,230,205";
    // Beacon of light under the active ring so it reads from across the valley.
    if (active && centre) {
      const foot = project(cam, ring.x, terrainHeight(ring.x, ring.z), ring.z);
      if (foot) {
        const beam = ctx.createLinearGradient(0, centre.y, 0, foot.y);
        beam.addColorStop(0, "rgba(255,184,77,0.34)"); beam.addColorStop(1, "rgba(255,184,77,0)");
        ctx.fillStyle = beam;
        const w = clamp(tube * 3.2, 5, 30);
        ctx.fillRect(centre.x - w / 2, centre.y, w, foot.y - centre.y);
      }
    }
    ctx.lineJoin = "round";
    ctx.strokeStyle = `rgba(${colour},0.30)`;
    ctx.lineWidth = tube * 2.7;
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    ctx.strokeStyle = `rgba(${colour},${ring.passed ? 0.55 : 0.98})`;
    ctx.lineWidth = tube;
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    // Lanterns around the rim.
    for (let i = 0; i < 12; i++) {
      const p = pts[i * 3];
      const flicker = 0.8 + 0.2 * Math.sin(time * 5 + i * 1.7 + ring.index);
      ctx.fillStyle = `rgba(255,220,150,${flicker})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(tube * 0.62, 1.4, 7), 0, Math.PI * 2); ctx.fill();
    }
    if (centre && depth < 2600) {
      ctx.fillStyle = active ? "#fff3d6" : "rgba(246,234,208,0.85)";
      ctx.font = `bold ${clamp(VIEW.focal / depth * 17, 12, 30)}px Georgia`;
      ctx.textAlign = "center";
      ctx.fillText(ring.passed ? "✓" : String(ring.index + 1), centre.x, centre.y + 8);
    }
  }
}

export function drawClouds(ctx, cam, skyName) {
  const span = 5200;
  const clouds = CLOUDS.map((c) => {
    const x = wrapNear(c.x, cam.x, span), z = wrapNear(c.z, cam.z, span);
    const p = project(cam, x, c.y, z);
    return p ? { ...c, p } : null;
  }).filter(Boolean).sort((a, b) => b.p.depth - a.p.depth);
  for (const c of clouds) {
    if (c.p.depth < 680 || c.p.depth > 4200) continue;
    const w = c.scale * c.p.scale * 1.25, h = w * 0.30;
    const base = skyName === "dusk" ? "255,196,168" : "255,252,246";
    ctx.fillStyle = `rgba(${base},${0.20 + c.shade * 0.22})`;
    for (const [ox, oy, s] of [[-0.34, 0.08, 0.62], [0, -0.1, 0.86], [0.36, 0.06, 0.58], [0.08, 0.14, 0.7]]) {
      ctx.beginPath();
      ctx.ellipse(c.p.x + ox * w, c.p.y + oy * h, w * s * 0.52, h * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The Emberwing in chase view: a high-wing mail plane with lantern lights.
export function drawAircraft(ctx, plane, mode, time) {
  if (mode === "cockpit") { drawCockpit(ctx, plane, time); return; }
  const cx = VIEW.width / 2 + Math.sin(plane.roll) * 26;
  const cy = VIEW.height * 0.60 - plane.pitch * 150;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  const bank = Math.sin(plane.roll);
  // Shadow-side wing first, then the lit wing; foreshorten with bank.
  const wing = (side) => {
    const tipX = side * (268 - Math.abs(bank) * 54);
    const tipY = -34 - bank * side * 58;
    ctx.fillStyle = side < 0 ? "#c9542e" : "#e86a38";
    ctx.beginPath();
    ctx.moveTo(side * 26, -6); ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX - side * 16, tipY + 30); ctx.lineTo(side * 34, 34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f6ead0";
    ctx.beginPath();
    ctx.moveTo(side * 150, -20 - bank * side * 30);
    ctx.lineTo(tipX, tipY); ctx.lineTo(tipX - side * 16, tipY + 30);
    ctx.lineTo(side * 158, 12 - bank * side * 30);
    ctx.closePath(); ctx.fill();
    // Aileron hinge line and wingtip lantern.
    ctx.strokeStyle = "rgba(90,40,24,0.55)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(side * 92, 22); ctx.lineTo(tipX - side * 24, tipY + 26); ctx.stroke();
    const lamp = side < 0 ? "#ff5148" : "#52e08a";
    ctx.fillStyle = lamp;
    ctx.beginPath(); ctx.arc(tipX - side * 8, tipY + 15, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = side < 0 ? "rgba(255,81,72,0.30)" : "rgba(82,224,138,0.30)";
    ctx.beginPath(); ctx.arc(tipX - side * 8, tipY + 15, 20, 0, Math.PI * 2); ctx.fill();
  };
  wing(-1); wing(1);
  // Tailplane and fin, nearest the camera.
  ctx.fillStyle = "#d95f33";
  ctx.beginPath();
  ctx.moveTo(-118, 118); ctx.lineTo(118, 118); ctx.lineTo(88, 146); ctx.lineTo(-88, 146);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f6ead0";
  ctx.beginPath();
  ctx.moveTo(-14, 66); ctx.lineTo(0, -2); ctx.lineTo(17, 66); ctx.lineTo(12, 132); ctx.lineTo(-12, 132);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c9542e";
  ctx.font = "bold 25px Georgia"; ctx.textAlign = "center";
  ctx.fillText("✉", 0, 62);
  // Fuselage tapering away to the engine cowling.
  const body = ctx.createLinearGradient(-44, 0, 44, 0);
  body.addColorStop(0, "#a8432a"); body.addColorStop(0.45, "#ef7c46"); body.addColorStop(1, "#b34a2c");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-40, 128); ctx.quadraticCurveTo(-48, 30, -27, -58);
  ctx.quadraticCurveTo(-16, -104, 0, -112);
  ctx.quadraticCurveTo(16, -104, 27, -58);
  ctx.quadraticCurveTo(48, 30, 40, 128);
  ctx.quadraticCurveTo(0, 148, -40, 128);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(246,234,208,0.85)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-39, 92); ctx.quadraticCurveTo(0, 108, 39, 92); ctx.stroke();
  // Canopy glass with a sky reflection.
  const glass = ctx.createLinearGradient(0, -78, 0, 6);
  glass.addColorStop(0, "#cfeef7"); glass.addColorStop(0.55, "#5d93ad"); glass.addColorStop(1, "#2e4d63");
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -34, 25, 48, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.ellipse(-9, -56, 7, 24, 0.35, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#7a3520"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, -34, 25, 48, 0, 0, Math.PI * 2); ctx.stroke();
  // Propeller blur and spinner ahead of the cowling.
  const blur = 0.16 + plane.throttle * 0.22;
  ctx.fillStyle = `rgba(40,34,30,${blur})`;
  ctx.beginPath(); ctx.ellipse(0, -116, 96, 17, Math.sin(plane.prop) * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(246,234,208,${0.25 + plane.throttle * 0.4})`;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, -116, 96, 17, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#39434c";
  ctx.beginPath(); ctx.ellipse(0, -112, 15, 11, 0, 0, Math.PI * 2); ctx.fill();
  // Fixed gear legs and spats peeking below the wing.
  ctx.strokeStyle = "#39434c"; ctx.lineWidth = 8; ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 34, 62); ctx.lineTo(side * 66, 118); ctx.stroke();
    ctx.fillStyle = "#26313a";
    ctx.beginPath(); ctx.ellipse(side * 70, 128, 17, 24, side * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f6ead0";
    ctx.beginPath(); ctx.arc(side * 70, 128, 6, 0, Math.PI * 2); ctx.fill();
  }
  // Exhaust shimmer and a blinking tail lantern.
  if (plane.throttle > 0.25 && !plane.crashed) {
    ctx.fillStyle = "rgba(255,220,190,0.20)";
    for (let i = 0; i < 4; i++) {
      const t = ((time * 2.4 + i * 0.25) % 1);
      ctx.beginPath();
      ctx.ellipse(30 + t * 26, 96 + t * 54, 6 + t * 17, 4 + t * 10, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (Math.sin(time * 4.4) > 0.25) {
    ctx.fillStyle = "#fff3d6";
    ctx.beginPath(); ctx.arc(0, 140, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawCockpit(ctx, plane, time) {
  const cx = VIEW.width / 2, horizonY = VIEW.height * 0.58 - plane.pitch * 260;
  // Engine cowling and propeller arc.
  ctx.fillStyle = "#c9542e";
  ctx.beginPath();
  ctx.moveTo(cx - 210, VIEW.height); ctx.quadraticCurveTo(cx - 150, horizonY + 66, cx, horizonY + 52);
  ctx.quadraticCurveTo(cx + 150, horizonY + 66, cx + 210, VIEW.height);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = `rgba(40,34,30,${0.14 + plane.throttle * 0.2})`;
  ctx.beginPath(); ctx.ellipse(cx, horizonY + 44, 330, 42, Math.sin(plane.prop) * 0.05, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#39434c";
  ctx.beginPath(); ctx.ellipse(cx, horizonY + 48, 34, 22, 0, 0, Math.PI * 2); ctx.fill();
  // Canopy pillars.
  ctx.strokeStyle = "rgba(38,49,58,0.92)"; ctx.lineWidth = 26; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(38, VIEW.height); ctx.quadraticCurveTo(120, 300, 300, 44); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(VIEW.width - 38, VIEW.height); ctx.quadraticCurveTo(VIEW.width - 120, 300, VIEW.width - 300, 44); ctx.stroke();
  ctx.lineWidth = 18;
  ctx.beginPath(); ctx.moveTo(300, 44); ctx.quadraticCurveTo(cx, -26, VIEW.width - 300, 44); ctx.stroke();
  void time;
}

export function drawPlaneShadow(ctx, cam, plane) {
  const ground = terrainHeight(plane.x, plane.z);
  const p = project(cam, plane.x + 26, ground + 2, plane.z + 18);
  if (!p) return;
  const height = plane.y - ground;
  const s = clamp(p.scale * 15, 3, 44) * clamp(1 - height / 1400, 0.25, 1);
  ctx.fillStyle = `rgba(20,34,28,${clamp(0.42 - height / 1800, 0.06, 0.42)})`;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, s * 1.7, s * 0.42, -plane.roll * 0.4, 0, Math.PI * 2); ctx.fill();
}
