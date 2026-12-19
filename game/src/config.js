// Mission definitions and the shared colour palette for Emberwing Courier.

export const VIEW = { width: 1280, height: 720, focal: 760 };

export const PALETTE = {
  ink: "#17222b", paper: "#f6ead0", amber: "#ffb84d", ember: "#ff7a3c",
  teal: "#2ec4b6", skyTop: "#2e6f9e", skyMid: "#8fc7d9", horizon: "#f7c873",
  panel: "rgba(16, 28, 38, 0.78)", panelLine: "rgba(246, 234, 208, 0.35)",
  good: "#7be495", warn: "#ffd166", bad: "#ff6b5e",
};

// Each sortie is a ring course over the same valley, ending on runway 36.
// Ring entries are [east, altitude, north, radius] in metres.
export const MISSIONS = [
  {
    id: "dawn", name: "1 · Dawn Mail Run", short: "Dawn Mail",
    brief: "Thread five dawn rings over the river, then bring the mail home to runway 36.",
    sky: "dawn", wind: 2, fuel: 100, par: 150,
    start: { x: -420, y: 430, z: -1750, heading: 0.22, speed: 118 },
    rings: [
      [-260, 430, -1050, 95], [180, 500, -420, 90], [520, 560, 260, 88],
      [120, 470, 900, 86], [-340, 380, 1450, 84],
    ],
    cargo: null,
  },
  {
    id: "canyon", name: "2 · Canyon Cargo", short: "Canyon Cargo",
    brief: "Stay low through the canyon gates and drop the medicine crate (X) on the amber target.",
    sky: "day", wind: 5, fuel: 88, par: 175,
    start: { x: 650, y: 360, z: -1900, heading: -0.18, speed: 124 },
    rings: [
      [430, 330, -1200, 80], [60, 300, -560, 76], [-420, 340, 80, 76],
      [-650, 430, 760, 80], [-180, 500, 1380, 84],
    ],
    cargo: { x: -520, z: 430, radius: 150 },
  },
  {
    id: "night", name: "3 · Night Lanterns", short: "Night Lanterns",
    brief: "Six lantern rings in a crosswind at dusk. Fuel is tight; fly the throttle, not the clock.",
    sky: "dusk", wind: 9, fuel: 74, par: 190,
    start: { x: -850, y: 620, z: -1600, heading: 0.42, speed: 122 },
    rings: [
      [-520, 600, -900, 84], [40, 680, -300, 82], [620, 620, 300, 80],
      [560, 500, 980, 80], [-60, 460, 1500, 82], [-620, 420, 1050, 84],
    ],
    cargo: null,
  },
];

export const SKIES = {
  dawn: { top: "#35648f", mid: "#93c6d8", low: "#f9cf8a", sun: "#fff0bd", fog: [247, 199, 115], ambient: 1 },
  day: { top: "#2f7fc4", mid: "#9fd4e8", low: "#e8f3d8", sun: "#fff7d6", fog: [190, 220, 220], ambient: 1.08 },
  dusk: { top: "#26355e", mid: "#7a6a9e", low: "#ff9e5e", sun: "#ffb37a", fog: [214, 145, 110], ambient: 0.82 },
};

export const RUNWAY = { x: 0, z: 0, length: 980, width: 64, heading: 0, name: "36" };
export const WORLD_RADIUS = 2600;
