import { useLive } from '../state/live';
import { useUi } from '../state/ui';

const seated = () => useLive.getState().seat !== null;
const typing = (target: EventTarget | null) => target instanceof HTMLInputElement && target.type !== 'radio' && target.type !== 'checkbox';

export type Intent = {
  /** -1 to 1. Positive is forward. */
  forward: number;
  /** -1 to 1. Positive is right. */
  strafe: number;
  run: boolean;
  jump: boolean;
  /** One-off actions: true for the single frame after the key goes down. */
  throw?: boolean;
  grab?: boolean;
  stick?: boolean;
  flop?: boolean;
};

type Act = 'throw' | 'grab' | 'stick' | 'flop';
const ACTS: Record<string, Act> = { KeyE: 'grab', KeyF: 'stick', KeyR: 'flop' };

const KEYS: Record<string, 'up' | 'down' | 'left' | 'right' | 'run' | 'jump'> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump',
};

/** Turns keyboard and mouse into intent. Touch or a gamepad can write the same fields later. */
export class Input {
  readonly look = { yaw: Math.PI, pitch: 0.16, distance: 6.2 };
  /** Looking round from a seat: turned away from straight ahead, and how far back the view is (0 to 1). */
  readonly glance = { yaw: 0, pitch: 0, back: 0 };
  /** When the mouse last moved the view, so the camera knows when to drift back behind you. */
  lastLook = -10;
  private held = new Set<string>();
  private dragging = false;
  private pressed = new Set<Act>();
  /** How far the mouse has gone since the button went down, to tell a click from a drag. */
  private dragged = 0;
  /** This browser won't capture the mouse, so a plain click has to throw. */
  private noLock = false;

  attach(canvas: HTMLElement): () => void {
    const stop = new AbortController();
    const on = { signal: stop.signal };
    const playing = () => useUi.getState().started && !useUi.getState().settingsOpen;

    window.addEventListener('keydown', (e) => {
      if (!playing() || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.code === 'KeyT' && !e.repeat) useUi.getState().toggleHour();
      const act = ACTS[e.code];
      if (act && !e.repeat) this.pressed.add(act);
      const key = KEYS[e.code];
      // At a table the keys belong to the buttons on screen.
      if (!key || seated()) return;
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
      this.dragged = 0;
      if (document.pointerLockElement === canvas) {
        this.pressed.add('throw');
        return;
      }
      // Dragging still works where the browser refuses to capture the pointer.
      if (e.pointerType === 'mouse' && !seated() && !document.pointerLockElement) {
        const lock = canvas.requestPointerLock?.() as Promise<void> | undefined;
        lock?.catch(() => (this.noLock = true));
      }
    }, on);
    window.addEventListener('pointerup', () => {
      if (this.dragging && this.dragged < 5 && this.noLock && playing() && !seated()) this.pressed.add('throw');
      this.dragging = false;
    }, on);
    window.addEventListener('pointermove', (e) => {
      if (!playing() || !(this.dragging || document.pointerLockElement === canvas)) return;
      this.dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (seated()) {
        this.glance.yaw = Math.min(1.1, Math.max(-1.1, this.glance.yaw - e.movementX * 0.0026));
        this.glance.pitch = Math.min(0.5, Math.max(-0.8, this.glance.pitch + e.movementY * 0.0022));
        return;
      }
      this.look.yaw -= e.movementX * 0.0026;
      this.look.pitch = Math.min(1.15, Math.max(-0.42, this.look.pitch + e.movementY * 0.0022));
      this.lastLook = performance.now() / 1000;
    }, on);
    canvas.addEventListener('wheel', (e) => {
      if (!playing()) return;
      e.preventDefault();
      if (seated()) {
        this.glance.back = Math.min(1, Math.max(0, this.glance.back + e.deltaY * 0.0012));
        return;
      }
      this.look.distance = Math.min(12, Math.max(2.6, this.look.distance * Math.exp(e.deltaY * 0.0011)));
    }, { ...on, passive: false });

    // Opening settings or taking a seat hands the mouse back and stops the player walking on.
    const letGo = () => {
      this.held.clear();
      this.pressed.clear();
      if (document.pointerLockElement) document.exitPointerLock();
    };
    const stopUi = useUi.subscribe((s) => s.settingsOpen && letGo());
    const stopLive = useLive.subscribe((s, before) => {
      if (s.asking && !before.asking) letGo();
      if (!s.seat || before.seat) return;
      letGo();
      Object.assign(this.glance, { yaw: 0, pitch: 0, back: 0 });
    });
    return () => {
      stop.abort();
      stopUi();
      stopLive();
    };
  }

  read(): Intent {
    const h = (k: string) => (this.held.has(k) ? 1 : 0);
    const intent: Intent = { forward: h('up') - h('down'), strafe: h('right') - h('left'), run: this.held.has('run'), jump: this.held.has('jump') };
    for (const act of this.pressed) intent[act] = true;
    this.pressed.clear();
    return intent;
  }
}

export const input = new Input();
