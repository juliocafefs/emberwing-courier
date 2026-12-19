// Keyboard and mouse controls. Held keys steer; taps toggle systems.

export function makeInput(canvas, onAction) {
  const held = new Set();
  const mouse = { down: false, x: 0, y: 0, steerX: 0, steerY: 0 };
  const handled = new Set([
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space",
    "KeyW", "KeyS", "KeyA", "KeyD", "KeyF", "KeyG", "KeyC", "KeyP",
    "KeyR", "KeyX", "KeyL", "Enter", "Digit1", "Digit2", "Digit3", "KeyM",
  ]);
  window.addEventListener("keydown", (event) => {
    if (handled.has(event.code)) event.preventDefault();
    if (!event.repeat) onAction(event.code);
    held.add(event.code);
  });
  window.addEventListener("keyup", (event) => held.delete(event.code));
  window.addEventListener("blur", () => held.clear());

  canvas.addEventListener("pointerdown", (event) => {
    mouse.down = true; mouse.x = event.clientX; mouse.y = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    onAction("PointerDown");
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!mouse.down) return;
    const rect = canvas.getBoundingClientRect();
    mouse.steerX = clampUnit((event.clientX - mouse.x) / (rect.width * 0.22));
    mouse.steerY = clampUnit((event.clientY - mouse.y) / (rect.height * 0.22));
  });
  const release = () => { mouse.down = false; mouse.steerX = 0; mouse.steerY = 0; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    onAction(event.deltaY < 0 ? "ThrottleUp" : "ThrottleDown");
  }, { passive: false });

  function clampUnit(v) { return Math.max(-1, Math.min(1, v)); }

  return {
    // ArrowUp pushes the nose down, as a stick does; mouse drag pulls it up.
    controls() {
      let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
      if (held.has("ArrowDown")) pitch += 1;
      if (held.has("ArrowUp")) pitch -= 1;
      if (held.has("ArrowLeft")) roll -= 1;
      if (held.has("ArrowRight")) roll += 1;
      if (held.has("KeyA")) rudder -= 1;
      if (held.has("KeyD")) rudder += 1;
      if (held.has("KeyW")) throttleDelta += 0.55;
      if (held.has("KeyS")) throttleDelta -= 0.55;
      if (mouse.down) { roll += mouse.steerX; pitch += mouse.steerY; }
      return {
        pitch: clampUnit(pitch), roll: clampUnit(roll), rudder,
        throttleDelta, brake: held.has("Space"),
      };
    },
  };
}
