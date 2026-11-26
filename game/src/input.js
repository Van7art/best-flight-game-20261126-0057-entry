// Keyboard and mouse: arrows or WASD for pitch and roll, Shift/Ctrl for
// throttle, F for flaps, B for brakes, C to switch chase/cockpit, M mute,
// P pause, R restart. Mouse position steers gently; click focuses the game.

export function makeInput() {
  return {
    keys: new Set(),
    mouseX: 0.5,
    mouseY: 0.5,
    mouseActive: false,
    /** The per-frame control vector the flight model reads. */
    pitch: 0,
    roll: 0,
    throttle: 0,
    flaps: 0,
    brake: false,
  };
}

const KEYMAP = {
  ArrowUp: 'pitchUp',
  KeyW: 'pitchUp',
  ArrowDown: 'pitchDown',
  KeyS: 'pitchDown',
  ArrowLeft: 'rollLeft',
  KeyA: 'rollLeft',
  ArrowRight: 'rollRight',
  KeyD: 'rollRight',
  ShiftLeft: 'throttleUp',
  ShiftRight: 'throttleUp',
  ControlLeft: 'throttleDown',
  ControlRight: 'throttleDown',
  KeyF: 'flaps',
  KeyB: 'brake',
};

export function attachInput(input, element, handlers) {
  const down = (e) => {
    if (e.code === 'KeyC' && handlers.onCamera) handlers.onCamera();
    if (e.code === 'KeyM' && handlers.onMute) handlers.onMute();
    if (e.code === 'KeyP' && handlers.onPause) handlers.onPause();
    if (e.code === 'KeyR' && handlers.onRestart) handlers.onRestart();
    if (e.code === 'Enter' && handlers.onConfirm) handlers.onConfirm();
    const action = KEYMAP[e.code];
    if (action) {
      input.keys.add(action);
      e.preventDefault();
    }
  };
  const up = (e) => {
    const action = KEYMAP[e.code];
    if (action) input.keys.delete(action);
  };
  const blur = () => input.keys.clear();
  const mouse = (e) => {
    const rect = element.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) / rect.width;
    input.mouseY = (e.clientY - rect.top) / rect.height;
    input.mouseActive = true;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  element.addEventListener('mousemove', mouse);
  element.addEventListener('mousedown', () => element.focus());
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
    element.removeEventListener('mousemove', mouse);
  };
}

/** Fold keys and mouse into one control vector for this frame. */
export function pollInput(input) {
  const k = input.keys;
  let pitch = 0;
  let roll = 0;
  // Arrow keys follow the casual reading: Up climbs, Down descends.
  if (k.has('pitchUp')) pitch += 1;
  if (k.has('pitchDown')) pitch -= 1;
  if (k.has('rollLeft')) roll -= 1;
  if (k.has('rollRight')) roll += 1;
  // Mouse steers gently when it has moved off centre.
  if (input.mouseActive) {
    const mx = (input.mouseX - 0.5) * 2;
    const my = (input.mouseY - 0.5) * 2;
    if (Math.abs(mx) > 0.12) roll += mx * 0.7;
    if (Math.abs(my) > 0.12) pitch -= my * 0.5;
  }
  input.pitch = Math.max(-1, Math.min(1, pitch));
  input.roll = Math.max(-1, Math.min(1, roll));
  input.throttle = (k.has('throttleUp') ? 1 : 0) - (k.has('throttleDown') ? 1 : 0);
  input.flaps = k.has('flaps') ? 1 : 0;
  input.brake = k.has('brake');
  return input;
}
