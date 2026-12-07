// Keyboard + mouse input. One object the engine reads each step; the menu
// reads the same keys through a small edge-triggered queue.

export function createInput() {
  return {
    up: false, down: false, left: false, right: false,
    shoot: false, pass: false, sprint: false,
    mouseX: 0, mouseY: 0, mouseDown: false,
    pressed: new Set(), // keys pressed since the last consume
  };
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'shoot',
  KeyX: 'pass',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

export function attachInput(input, canvas) {
  const onDown = (e) => {
    const name = KEYMAP[e.code];
    if (name) {
      input[name] = true;
      input.pressed.add(e.code);
      e.preventDefault();
    }
    if (e.code === 'KeyR') input.pressed.add('KeyR');
    if (e.code === 'KeyM') input.pressed.add('KeyM');
    if (e.code === 'Enter') input.pressed.add('Enter');
    if (e.code === 'Digit1') input.pressed.add('Digit1');
    if (e.code === 'Digit2') input.pressed.add('Digit2');
    if (e.code === 'Digit3') input.pressed.add('Digit3');
  };
  const onUp = (e) => {
    const name = KEYMAP[e.code];
    if (name) input[name] = false;
  };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    input.mouseY = ((e.clientY - r.top) / r.height) * 480;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    input.mouseY = ((e.clientY - r.top) / r.height) * 480;
    input.mouseDown = true;
    // Clicking toward a spot passes to a teammate there; holding the mouse
    // charges a power shot the same way Space does.
    input.shoot = true;
    input.pressed.add('Mouse');
  });
  window.addEventListener('pointerup', () => {
    input.mouseDown = false;
    input.shoot = false;
  });
  return () => {
    window.removeEventListener('keydown', onDown);
    window.removeEventListener('keyup', onUp);
  };
}

export function consumePress(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}
