// Keyboard + mouse state mapped to rebindable actions.
// Mouse buttons are exposed as the codes 'Mouse0' (left), 'Mouse1', 'Mouse2' (right).

export class Input {
  constructor(target, getBinds) {
    this.target = target;
    this.getBinds = getBinds;
    this.down = new Set();
    this.pressedCodes = new Set();
    this.releasedCodes = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.enabled = true;
    this.captureNext = null;
    this.textFocus = false;

    this.onKeyDown = (e) => {
      if (this.captureNext) {
        e.preventDefault();
        const cb = this.captureNext;
        this.captureNext = null;
        cb(e.code);
        return;
      }
      if (this.textFocus) return;
      if (['Tab', 'Space', 'Backquote'].includes(e.code) && this.enabled) e.preventDefault();
      if (!this.down.has(e.code)) this.pressedCodes.add(e.code);
      this.down.add(e.code);
    };
    this.onKeyUp = (e) => {
      this.down.delete(e.code);
      this.releasedCodes.add(e.code);
    };
    this.onMouseDown = (e) => {
      const code = `Mouse${e.button}`;
      if (this.captureNext) {
        e.preventDefault();
        const cb = this.captureNext;
        this.captureNext = null;
        cb(code);
        return;
      }
      if (!this.down.has(code)) this.pressedCodes.add(code);
      this.down.add(code);
    };
    this.onMouseUp = (e) => {
      const code = `Mouse${e.button}`;
      this.down.delete(code);
      this.releasedCodes.add(code);
    };
    this.onMouseMove = (e) => {
      if (document.pointerLockElement) {
        this.mouseDX += e.movementX || 0;
        this.mouseDY += e.movementY || 0;
      }
    };
    this.onBlur = () => this.down.clear();
    this.onContext = (e) => e.preventDefault();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('contextmenu', this.onContext);
  }

  codes(action) {
    const binds = this.getBinds();
    return binds[action] || [];
  }

  held(action) {
    for (const c of this.codes(action)) if (this.down.has(c)) return true;
    return false;
  }

  pressed(action) {
    for (const c of this.codes(action)) if (this.pressedCodes.has(c)) return true;
    return false;
  }

  released(action) {
    for (const c of this.codes(action)) if (this.releasedCodes.has(c)) return true;
    return false;
  }

  consumeMouse() {
    const d = { x: this.mouseDX, y: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }

  // Call once at the end of every frame.
  endFrame() {
    this.pressedCodes.clear();
    this.releasedCodes.clear();
  }

  clear() {
    this.down.clear();
    this.pressedCodes.clear();
    this.releasedCodes.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
  }

  capture(cb) {
    this.captureNext = cb;
  }
}

export function codeLabel(code) {
  if (!code) return '—';
  if (code === 'Mouse0') return 'LMB';
  if (code === 'Mouse1') return 'MMB';
  if (code === 'Mouse2') return 'RMB';
  if (code.startsWith('Mouse')) return `M${code.slice(5)}`;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ShiftLeft') return 'L-Shift';
  if (code === 'ShiftRight') return 'R-Shift';
  if (code === 'ControlLeft') return 'L-Ctrl';
  if (code === 'Backquote') return '~';
  return code;
}
