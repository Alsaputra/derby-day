// Derby Day — keyboard and mouse input.
// Tracks held keys, turns presses into one-frame edge pulses, and maps a
// mouse click to a point on the canvas.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.move = { x: 0, y: 0 };
    this.shoot = false;
    this.shootAt = null;
    this.pass = false;
    this.switchPlayer = false;
    this.pausePressed = false;
    this.mutePressed = false;
    this.startPressed = false;
    this._onKeyDown = (e) => this.onKeyDown(e);
    this._onKeyUp = (e) => this.onKeyUp(e);
    this._onMouseDown = (e) => this.onMouseDown(e);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    canvas.addEventListener('mousedown', this._onMouseDown);
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
  }

  onKeyDown(e) {
    const gameKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];
    if (gameKeys.includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    if (e.key === ' ') this.shoot = true;
    if (e.key === 'x' || e.key === 'X') this.pass = true;
    if (e.key === 'q' || e.key === 'Q') this.switchPlayer = true;
    if (e.key === 'p' || e.key === 'P') this.pausePressed = true;
    if (e.key === 'm' || e.key === 'M') this.mutePressed = true;
    if (e.key === 'Enter') this.startPressed = true;
  }

  onKeyUp(e) {
    this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  }

  onMouseDown(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
    this.shootAt = { x, y };
    this.startPressed = true;
  }

  /** Recompute the held movement vector from the keys. */
  pollMove() {
    let x = 0;
    let y = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('a')) x -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('d')) x += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('w')) y -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('s')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    this.move = { x, y };
  }

  /** Take this frame's edge pulses; call once per frame after stepping. */
  consumeEdges() {
    const edges = {
      shoot: this.shoot,
      shootAt: this.shootAt,
      pass: this.pass,
      switchPlayer: this.switchPlayer,
    };
    this.shoot = false;
    this.shootAt = null;
    this.pass = false;
    this.switchPlayer = false;
    return edges;
  }

  /** Take the UI pulses (pause / mute / start); call once per frame. */
  consumeUi() {
    const ui = {
      pause: this.pausePressed,
      mute: this.mutePressed,
      start: this.startPressed,
    };
    this.pausePressed = false;
    this.mutePressed = false;
    this.startPressed = false;
    return ui;
  }
}
