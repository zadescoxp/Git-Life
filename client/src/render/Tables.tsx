import { CASINO, SEAT_ANGLES, TABLE, TABLES, type Card, type TableInfo } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CylinderGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { AREA, cardShift, onto } from '../casino/print';
import { printed } from '../casino/reels';
import { GeoBuilder, MODE } from '../gfx/geo';
import { LooseSet } from '../gfx/loose';
import { printMaterial } from '../gfx/materials';
import { PALETTE as P } from '../gfx/palette';
import { cityUniforms } from '../gfx/uniforms';
import { crowd } from '../sim/crowd';
import { onLive, useLive, type LiveTable } from '../state/live';
import { CARD_SPOTS } from '../world/interior';
import { FRAME } from './order';

const CARD = { w: 0.2, h: 0.28 };
const TOP = TABLE.height + 0.016;
const SHOE = { x: 1.12, z: 0.02 };
const DISCARD = { x: -1.18, z: -0.12 };
const TRAY = { x: 0, z: -0.26 };
export const CHIPS = [[1000, '#ffc233'], [500, '#7a4fe0'], [100, '#1c1838'], [50, '#1f8f63'], [10, '#3a78e8'], [5, '#e0312f']] as const;
const VIEW = 30;

type Place = { x: number; z: number; yaw: number };
type FlyingCard = { card: Card | null; from: Place; to: Place; at: number; layer: number; face: number; gone: number; table: TableInfo };
type Pile = { table: TableInfo; amount: number; x: number; z: number; tx: number; tz: number; from: number };

function cardGeometry() {
  const [x, z] = [CARD.w / 2, CARD.h / 2];
  const front = printed([-x, 0, z, x, 0, z, x, 0, -z, -x, 0, z, x, 0, -z, -x, 0, -z], Array.from({ length: 6 }, () => [0, 1, 0]).flat(), [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  onto(front, AREA.card, 2);
  const back = printed([-x, -0.001, -z, x, -0.001, -z, x, -0.001, z, -x, -0.001, -z, x, -0.001, z, -x, -0.001, z], Array.from({ length: 6 }, () => [0, -1, 0]).flat(), [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  onto(back, AREA.back, 2);
  const join = (key: string) => [...front.getAttribute(key).array, ...back.getAttribute(key).array];
  const g = printed(join('position'), join('normal'), join('uv'));
  // Only the front moves about the sheet. Every card has the same back.
  const mat = g.getAttribute('aMat');
  for (let i = 0; i < 6; i++) mat.setZ(i, 1);
  return g;
}

function chipGeometry() {
  const b = new GeoBuilder();
  b.add(new CylinderGeometry(0.046, 0.046, 0.0145, 14), 0, 0.0072, 0, '#ffffff', { mode: MODE.bare, tint: 1 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.boxAt(0.02, 0.0152, 0.012, Math.sin(a) * 0.0415, 0.0073, Math.cos(a) * 0.0415, P.cream, { mode: MODE.bare, rot: [0, a, 0] });
  }
  b.cyl(0.024, 0.024, 0.0155, 10, 0, 0, 0, P.cream, { mode: MODE.bare });
  return b.build();
}

function markerGeometry() {
  const b = new GeoBuilder();
  b.torus(0.185, 0.012, 0, 0, 0, '#ffe04a', { mode: MODE.lamp, glow: 2.6, rot: [Math.PI / 2, 0, 0] }, 26, 5);
  b.cone(0.035, 0.07, 4, 0, 0.3, 0, '#ffe04a', { mode: MODE.lamp, glow: 2, rot: [Math.PI, 0, 0] });
  return b.build();
}

/** Beside the table, at an angle round from the middle and a distance out. */
const polar = (angle: number, r: number, along = 0) => ({ x: Math.sin(angle) * r + Math.cos(angle) * along, z: Math.cos(angle) * r - Math.sin(angle) * along });
const seatAngle = (seat: number) => -SEAT_ANGLES[seat]!;

export function handSpot(seat: number, hand: number, hands: number): { angle: number; along: number } {
  return { angle: seatAngle(seat), along: (hand - (hands - 1) / 2) * (hands > 2 ? 0.17 : 0.27) };
}

function cardPlace(seat: number, hand: number, hands: number, index: number, count: number): Place {
  const { angle, along } = handSpot(seat, hand, hands);
  const step = hands > 1 ? 0.045 : Math.min(0.11, 0.36 / Math.max(1, count - 1));
  const p = polar(angle, CARD_SPOTS.seat - index * (hands > 1 ? 0.05 : 0.014), along + (index - (count - 1) / 2) * step);
  return { ...p, yaw: angle };
}

const dealerPlace = (index: number, count: number): Place => {
  const step = Math.min(0.215, 0.95 / count);
  return { x: (index - (count - 1) / 2) * step, z: CARD_SPOTS.dealer.z, yaw: 0 };
};

const m = new Matrix4();
const world = new Matrix4();
const q = new Quaternion();
const q2 = new Quaternion();
const p = new Vector3();
const s = new Vector3();
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Cards and chips on every table, moved towards wherever the server last said they are. */
export function Tables() {
  const sets = useMemo(() => ({
    cards: new LooseSet(cardGeometry(), 220, { material: printMaterial }),
    chips: new LooseSet(chipGeometry(), 900),
    marker: new LooseSet(markerGeometry(), TABLES.length),
  }), []);
  const game = useMemo(() => ({ cards: new Map<string, FlyingCard>(), piles: new Map<string, Pile>(), rounds: new Map<string, number>(), time: 0 }), []);

  useEffect(() => {
    const show = (table: LiveTable) => arrange(game, table);
    for (const t of Object.values(useLive.getState().tables)) show(t);
    const stop = onLive((message) => {
      if (message.t === 'welcome') {
        game.cards.clear();
        game.piles.clear();
      }
      if (message.t === 'welcome') message.tables.forEach((t) => show({ ...t, at: 0 }));
      if (message.t === 'table') show({ ...message.table, at: 0 });
    });
    return () => {
      stop();
      for (const set of Object.values(sets)) set.dispose();
    };
  }, [game, sets]);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    game.time += dt;
    const { time } = game;
    const near = (t: TableInfo) => Math.hypot(camera.position.x - t.x, camera.position.z - t.z) < VIEW;

    sets.cards.begin();
    for (const [key, c] of game.cards) {
      if (time < c.at) continue;
      const t = Math.min(1, (time - c.at) / 0.36);
      if (c.gone > 0 && time > c.gone + 0.36) {
        game.cards.delete(key);
        continue;
      }
      const e = smooth(t);
      const want = c.card && t > 0.45 ? 1 : 0;
      c.face += Math.sign(want - c.face) * Math.min(Math.abs(want - c.face), dt * 4.2);
      if (!near(c.table)) continue;
      const turn = c.from.yaw + (c.to.yaw - c.from.yaw) * e;
      p.set(c.from.x + (c.to.x - c.from.x) * e, TOP + c.layer * 0.0022 + Math.sin(Math.PI * e) * 0.05 + Math.sin(Math.PI * c.face) * CARD.w * 0.5, c.from.z + (c.to.z - c.from.z) * e);
      q.setFromAxisAngle(Y, turn).multiply(q2.setFromAxisAngle(Z, (1 - smooth(c.face)) * Math.PI));
      const [u, v] = c.card ? cardShift(c.card) : [0, 0];
      sets.cards.push(tableMatrix(c.table).multiply(m.compose(p, q, s.set(1, 1, 1))), '#ffffff', u, v);
    }
    sets.cards.end();

    sets.chips.begin();
    for (const pile of game.piles.values()) {
      if (time < pile.from) continue;
      const k = 1 - Math.exp(-9 * dt);
      pile.x += (pile.tx - pile.x) * k;
      pile.z += (pile.tz - pile.z) * k;
      if (!near(pile.table)) continue;
      let left = pile.amount;
      const stacks: { n: number; color: string }[] = [];
      for (const [value, color] of CHIPS) {
        const n = Math.floor(left / value);
        left -= n * value;
        for (let rest = n; rest > 0; rest -= 10) stacks.push({ n: Math.min(10, rest), color });
      }
      const angle = Math.atan2(pile.x, pile.z);
      stacks.slice(0, 5).forEach(({ n, color }, i) => {
        const along = (i - (Math.min(5, stacks.length) - 1) / 2) * 0.096;
        for (let j = 0; j < n; j++) {
          const jitter = Math.sin(j * 5.3 + i * 2.1) * 0.003;
          p.set(pile.x + Math.cos(angle) * along + jitter, TOP + j * 0.0148, pile.z - Math.sin(angle) * along + jitter);
          sets.chips.push(tableMatrix(pile.table).multiply(m.compose(p, q.setFromAxisAngle(Y, j * 1.7 + i), s.set(1, 1, 1))), color);
        }
      });
    }
    sets.chips.end();

    sets.marker.begin();
    const pulse = 1 + Math.sin(cityUniforms.uTime.value * 5) * 0.05;
    for (const t of TABLES) {
      const live = useLive.getState().tables[t.id];
      if (!live?.turn || !near(t)) continue;
      const hands = live.seats[live.turn.seat]?.hands.length ?? 1;
      const { angle, along } = handSpot(live.turn.seat, live.turn.hand, hands);
      const at = polar(angle, CARD_SPOTS.bet, along);
      sets.marker.push(tableMatrix(t).multiply(m.compose(p.set(at.x, TOP + 0.01, at.z), q.identity(), s.setScalar(pulse * (hands > 2 ? 0.6 : 1)))), '#ffffff');
    }
    sets.marker.end();
  }, FRAME.world);

  return <>{Object.values(sets).map((set) => <primitive key={set.mesh.uuid} object={set.mesh} />)}</>;
}

const tableMatrix = (t: TableInfo) => world.makeRotationY(t.yaw).setPosition(t.x, 0, t.z);

type Game = { cards: Map<string, FlyingCard>; piles: Map<string, Pile>; rounds: Map<string, number>; time: number };

/** Works out where everything on a table should be now, and sends it there. */
function arrange(game: Game, live: LiveTable) {
  const table = TABLES.find((t) => t.id === live.id);
  if (!table) return;
  const { time } = game;
  const first = !game.rounds.has(live.id);
  game.rounds.set(live.id, live.round);
  const seen = new Set<string>();
  const players = live.seats.filter((x) => x && x.hands.length > 0).length;
  let order = 0;

  const put = (key: string, card: Card | null, to: Place, layer: number, delay: number, from?: Place) => {
    const id = `${live.id}/${live.round}/${key}`;
    seen.add(id);
    const now = game.cards.get(id);
    if (!now) {
      const start = from ?? { ...SHOE, yaw: -0.35 };
      game.cards.set(id, { card, from: first ? to : start, to, at: first ? time - 1 : time + delay, layer, face: first && card ? 1 : 0, gone: 0, table });
      if (delay >= 0 && !first && !from) {
        const dealer = crowd.people.get(`dealer-${live.id}`);
        if (dealer && dealer.motion.slapping < 0) dealer.motion.slapping = 0;
      }
      return;
    }
    now.card = card;
    now.layer = layer;
    if (Math.abs(now.to.x - to.x) + Math.abs(now.to.z - to.z) > 0.002) {
      const t = smooth(Math.min(1, Math.max(0, (time - now.at) / 0.36)));
      now.from = { x: now.from.x + (now.to.x - now.from.x) * t, z: now.from.z + (now.to.z - now.from.z) * t, yaw: now.from.yaw + (now.to.yaw - now.from.yaw) * t };
      now.at = Math.max(now.at, time);
      now.to = to;
    }
  };
  const dealing = (index: number, seat: number) => (live.phase === 'dealing' && index < 2 ? (index * (players + 1) + seat) * CASINO.time.dealCard : 0);

  live.seats.forEach((seat, si) => {
    if (!seat || seat.hands.length === 0) return;
    seat.hands.forEach((hand, hi) => hand.cards.forEach((card, ci) => {
      const from = hi > 0 && ci === 0 ? cardPlace(si, 0, 1, 1, 2) : undefined;
      put(`${si}/${hi}/${ci}`, card, cardPlace(si, hi, seat.hands.length, ci, hand.cards.length), ci + hi * 3, dealing(ci, order), from);
    }));
    order += 1;
  });
  live.dealer.cards.forEach((card, i) => put(`d/${i}`, card, dealerPlace(i, live.dealer.cards.length), i, dealing(i, players)));
  for (const [id, c] of game.cards) {
    if (c.gone > 0 || seen.has(id) || c.table.id !== live.id) continue;
    // Everything else is swept off to the side, face down.
    Object.assign(c, { from: c.to, to: { ...DISCARD, yaw: 0.3 }, at: time, gone: time, card: null });
  }

  const kept = new Set<string>();
  const pile = (key: string, amount: number, start: { x: number; z: number }, end: { x: number; z: number }, wait = 0) => {
    if (amount <= 0) return;
    const id = `${live.id}/${key}`;
    kept.add(id);
    const now = game.piles.get(id);
    if (!now) game.piles.set(id, { table, amount, ...(first ? end : start), tx: end.x, tz: end.z, from: time + (first ? 0 : wait) });
    else Object.assign(now, { amount, tx: end.x, tz: end.z });
  };
  live.seats.forEach((seat, si) => {
    if (!seat) return;
    const rack = polar(seatAngle(si), 1.44, 0.33);
    pile(`${si}/rack/${seat.id}`, seat.chips, rack, rack);
    if (seat.hands.length === 0) {
      pile(`${si}/bet/0`, seat.bet, rack, polar(seatAngle(si), CARD_SPOTS.bet));
      return;
    }
    seat.hands.forEach((hand, hi) => {
      const { angle, along } = handSpot(si, hi, seat.hands.length);
      const circle = polar(angle, CARD_SPOTS.bet, along);
      const lost = hand.result === 'lose' || hand.result === 'bust';
      pile(`${si}/bet/${hi}`, hand.bet, rack, lost ? TRAY : circle);
      if (hand.paid > hand.bet) pile(`${si}/won/${hi}`, hand.paid - hand.bet, TRAY, polar(angle, CARD_SPOTS.bet - 0.13, along + 0.1), 0.5);
    });
  });
  for (const [id, x] of game.piles) if (x.table.id === live.id && !kept.has(id)) game.piles.delete(id);
}
