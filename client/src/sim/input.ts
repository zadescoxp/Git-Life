import { useUi } from '../state/ui';

export type Intent = {
  /** -1 to 1. Positive is forward. */
  forward: number;
  /** -1 to 1. Positive is right. */
  strafe: number;
  run: boolean;
  jump: boolean;
};

const KEYS: Record<string, 'up' | 'down' | 'left' | 'right' | 'run' | 'jump'> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump',
};

/** Turns keyboard and mouse into intent. Touch or a gamepad can write the same fields later. */
export class Input {
  readonly look = { yaw: Math.PI, pitch: 0.16, distance: 6.2 };
  /** When the mouse last moved the view, so the camera knows when to drift back behind you. */
  lastLook = -10;
  private held = new Set<string>();
  private dragging = false;

  attach(canvas: HTMLElement): () => void {
    const stop = new AbortController();
    const on = { signal: stop.signal };
    const playing = () => useUi.getState().started && !useUi.getState().settingsOpen;

    window.addEventListener('keydown', (e) => {
      if (!playing() || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = KEYS[e.code];
      if (!key) return;
      e.preventDefault();
      this.held.add(key);
    }, on);
    window.addEventListener('keyup', (e) => {
      const key = KEYS[e.code];
      if (key) this.held.delete(key);
    }, on);
    window.addEventListener('blur', () => this.held.clear(), on);

    canvas.addEventListener('pointerdown', (e) => {
      if (!playing()) return;
      this.dragging = true;
      // Dragging still works where the browser refuses to capture the pointer.
      if (e.pointerType === 'mouse' && !document.pointerLockElement) {
        const lock = canvas.requestPointerLock?.() as Promise<void> | undefined;
        lock?.catch(() => undefined);
      }
    }, on);
    window.addEventListener('pointerup', () => (this.dragging = false), on);
    window.addEventListener('pointermove', (e) => {
      if (!playing() || !(this.dragging || document.pointerLockElement === canvas)) return;
      this.look.yaw -= e.movementX * 0.0026;
      this.look.pitch = Math.min(1.15, Math.max(-0.42, this.look.pitch + e.movementY * 0.0022));
      this.lastLook = performance.now() / 1000;
    }, on);
    canvas.addEventListener('wheel', (e) => {
      if (!playing()) return;
      e.preventDefault();
      this.look.distance = Math.min(12, Math.max(2.6, this.look.distance * Math.exp(e.deltaY * 0.0011)));
    }, { ...on, passive: false });

    // Opening settings hands the mouse back and stops the player walking on.
    const unsubscribe = useUi.subscribe((s) => {
      if (!s.settingsOpen) return;
      this.held.clear();
      if (document.pointerLockElement) document.exitPointerLock();
    });
    return () => {
      stop.abort();
      unsubscribe();
    };
  }

  read(): Intent {
    const h = (k: string) => (this.held.has(k) ? 1 : 0);
    return { forward: h('up') - h('down'), strafe: h('right') - h('left'), run: this.held.has('run'), jump: this.held.has('jump') };
  }
}

export const input = new Input();
