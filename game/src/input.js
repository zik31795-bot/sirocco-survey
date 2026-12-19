// input.js — keyboard + mouse flight controls.
//   Arrows / WASD pitch & roll · Shift/Ctrl throttle · Space air-brake
//   Drag with the mouse to steer · wheel = throttle · click = buttons
//   P pause · H help · M mute · R restart · Enter start/confirm

export function createInput(canvas, hooks) {
  const input = {
    keys: new Set(), pitch: 0, roll: 0,
    dragging: false, dragX: 0, dragY: 0, mousePitch: 0, mouseRoll: 0,
    pointer: { x: -1, y: -1, down: false },
  };
  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * canvas.width / r.width,
      y: (e.clientY - r.top) * canvas.height / r.height,
    };
  };
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!e.repeat) hooks.onKey(k, e);
    input.keys.add(k);
  });
  window.addEventListener("keyup", (e) => input.keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => { input.keys.clear(); input.dragging = false; });
  canvas.addEventListener("pointerdown", (e) => {
    const p = toCanvas(e);
    input.pointer = { x: p.x, y: p.y, down: true };
    input.dragging = true; input.dragX = p.x; input.dragY = p.y;
    input.mousePitch = 0; input.mouseRoll = 0;
    canvas.setPointerCapture(e.pointerId);
    hooks.onPointerDown(p.x, p.y);
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = toCanvas(e);
    input.pointer.x = p.x; input.pointer.y = p.y;
    if (input.dragging) {
      input.mouseRoll = clamp((p.x - input.dragX) / 150, -1, 1);
      input.mousePitch = clamp((input.dragY - p.y) / 130, -1, 1);
    }
  });
  const release = (e) => {
    const p = toCanvas(e);
    input.pointer.down = false; input.dragging = false;
    input.mousePitch = 0; input.mouseRoll = 0;
    hooks.onPointerUp(p.x, p.y);
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    hooks.onWheel(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });

  // Fold keys + mouse drag into one pitch/roll demand each frame.
  input.poll = () => {
    const k = input.keys;
    let pitch = 0, roll = 0;
    if (k.has("arrowup") || k.has("w")) pitch += 1;
    if (k.has("arrowdown") || k.has("s")) pitch -= 1;
    if (k.has("arrowleft") || k.has("a")) roll -= 1;
    if (k.has("arrowright") || k.has("d")) roll += 1;
    if (input.dragging) { pitch += input.mousePitch; roll += input.mouseRoll; }
    input.pitch = clamp(pitch, -1, 1);
    input.roll = clamp(roll, -1, 1);
    input.throttleUp = k.has("shift");
    input.throttleDown = k.has("control") || k.has("c");
    input.brake = k.has(" ");
    return input;
  };
  return input;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
