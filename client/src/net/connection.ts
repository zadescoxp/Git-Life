import { type CharacterId, type ClientMessage, type PlayerState, type ServerMessage } from '@commit-city/shared';
import { receive, useLive } from '../state/live';

const TOKEN = 'commit-casino:visit';

/**
 * The line to the server. It only passes messages on: the server decides what is allowed, and the
 * game shows whatever it says. A guest's token lives in this tab alone, so a second tab is a second
 * guest. Signed-in players are known by a cookie this code can't read.
 */
class Connection {
  private socket: WebSocket | null = null;
  private retry = 0;
  private wanted = false;
  private character: CharacterId = 'zuno';
  private sentAt = 0;
  private sent: PlayerState | null = null;

  open(character: CharacterId) {
    this.character = character;
    if (this.wanted) return;
    this.wanted = true;
    this.dial();
  }

  send(message: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  /** Reports where you are, about ten times a second when it has changed, and once a second when it hasn't: the server may have turned the last one down. */
  move(at: PlayerState) {
    const now = performance.now();
    const s = this.sent;
    if (now - this.sentAt < 95 || useLive.getState().status !== 'on') return;
    if (s && now - this.sentAt < 1000 && Math.abs(s.x - at.x) + Math.abs(s.y - at.y) + Math.abs(s.z - at.z) + Math.abs(s.yaw - at.yaw) + Math.abs(s.speed - at.speed) < 0.01) return;
    const round = (n: number) => Math.round(n * 1000) / 1000;
    this.sent = { x: at.x, y: at.y, z: at.z, yaw: at.yaw, speed: at.speed, grounded: at.grounded };
    this.sentAt = now;
    this.send({ t: 'move', at: { x: round(at.x), y: round(at.y), z: round(at.z), yaw: round(at.yaw), speed: round(at.speed), grounded: at.grounded } });
  }

  wear(character: CharacterId) {
    this.character = character;
    this.send({ t: 'character', character });
  }

  /** Tries again at once, for the button. */
  again() {
    this.retry = 0;
    this.wanted = true;
    this.dial();
  }

  private dial() {
    useLive.setState({ status: this.retry === 0 ? 'connecting' : 'lost' });
    const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`);
    this.socket = socket;
    this.sent = null;
    socket.onopen = () => this.send({ t: 'hello', token: readToken(), character: this.character });
    socket.onmessage = (e) => {
      const message = JSON.parse(String(e.data)) as ServerMessage;
      if (message.t === 'welcome') {
        if (message.token) saveToken(message.token);
        this.retry = 0;
      }
      receive(message);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      const { status } = useLive.getState();
      if (status === 'full' || status === 'elsewhere') return;
      useLive.setState({ status: 'lost', seat: null, people: {}, offer: null, asking: null });
      this.retry += 1;
      setTimeout(() => this.socket === null && this.dial(), Math.min(8000, 500 * 2 ** Math.min(this.retry, 5)));
    };
  }
}

function readToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN);
  } catch {
    return null;
  }
}
function saveToken(token: string) {
  try {
    sessionStorage.setItem(TOKEN, token);
  } catch {
    // Without storage a reload starts a new visit.
  }
}

export const connection = new Connection();
