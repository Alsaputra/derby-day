// Derby Day — keyboard and pointer. Arrows or WASD move the controlled
// player, Space shoots at goal, X passes to a mate, Q switches to the
// nearest mate to the ball, and a click shoots toward the pointer.
export class Input {
  constructor() {
    this.keys = new Set();
    this.shootQueued = false;
    this.passQueued = false;
    this.switchQueued = false;
    this.clickShoot = null;
    this.onStart = null;
    this.onPause = null;
    this.onMute = null;
    this.onAnyKey = null;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.shootQueued = true;
      if (e.code === 'KeyX') this.passQueued = true;
      if (e.code === 'KeyQ') this.switchQueued = true;
      if (e.code === 'KeyP' && this.onPause) this.onPause();
      if (e.code === 'KeyM' && this.onMute) this.onMute();
      if ((e.code === 'Space' || e.code === 'Enter') && this.onStart) this.onStart();
      if (this.onAnyKey) this.onAnyKey(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('pointerdown', (e) => {
      if (this.onStart) this.onStart();
      this.clickShoot = { x: e.clientX, y: e.clientY };
    });
  }

  get moveX() {
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  get moveY() {
    const up = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const down = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    return (down ? 1 : 0) - (up ? 1 : 0);
  }

  /** The one-frame action flags, consumed by the game loop. */
  takeActions() {
    const actions = {
      shoot: this.shootQueued,
      pass: this.passQueued,
      switch: this.switchQueued,
      clickShoot: this.clickShoot,
    };
    this.shootQueued = false;
    this.passQueued = false;
    this.switchQueued = false;
    this.clickShoot = null;
    return actions;
  }
}
