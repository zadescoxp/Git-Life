import { beside, POKER_TABLES, TABLE, TABLES } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Vector3 } from 'three';
import { FRAME } from '../render/order';
import { handSpot, pokerPlace, POKER_SPOTS, POT } from '../render/Tables';
import { RESULT, useLive } from '../state/live';
import { LOCAL_ID, players } from '../state/players';
import { useUi } from '../state/ui';
import { CARD_SPOTS } from '../world/interior';

const MOST = 26;
const v = new Vector3();
const number = new Intl.NumberFormat('en');

/**
 * Names over heads, and totals beside hands. Plain elements moved every frame, outside React, so
 * the lettering stays sharp and nothing re-renders.
 */
export function Labels() {
  const layer = useMemo(() => {
    const root = document.createElement('div');
    root.className = 'labels';
    root.setAttribute('aria-hidden', 'true');
    const tags = Array.from({ length: MOST }, () => {
      const el = document.createElement('div');
      el.style.display = 'none';
      root.append(el);
      return { el, text: '', kind: '' };
    });
    return { root, tags };
  }, []);
  useEffect(() => {
    document.querySelector('#root')!.append(layer.root);
    return () => layer.root.remove();
  }, [layer]);

  useFrame(({ camera, size }) => {
    let used = 0;
    const put = (x: number, y: number, z: number, text: string, kind: string, hold = false) => {
      const tag = layer.tags[used];
      if (!tag) return;
      v.set(x, y, z).project(camera);
      // Names at your own table stay on the screen even when their owner is just off it.
      if (hold && v.z < 1) v.set(Math.min(0.9, Math.max(-0.9, v.x)), Math.min(0.94, v.y), v.z);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.1) return;
      used += 1;
      if (tag.text !== text) tag.el.textContent = tag.text = text;
      if (tag.kind !== kind) tag.el.className = tag.kind = kind;
      tag.el.style.display = '';
      tag.el.style.transform = `translate(${((v.x + 1) / 2 * size.width).toFixed(1)}px, ${((1 - v.y) / 2 * size.height).toFixed(1)}px) translate(-50%, -50%)`;
    };
    const { seat, tables, poker, status } = useLive.getState();
    if (useUi.getState().started && status === 'on') {
      if (seat?.kind === 'table') {
        const table = tables[seat.table];
        const info = TABLES.find((t) => t.id === seat.table)!;
        if (table) {
          table.seats.forEach((s, i) => s?.hands.forEach((h, k) => {
            if (table.phase === 'dealing') return;
            const { angle, along } = handSpot(i, k, s.hands.length);
            const r = CARD_SPOTS.seat - 0.21 - (s.hands.length > 1 ? h.cards.length * 0.05 : 0);
            const p = beside(info, Math.sin(angle) * r + Math.cos(angle) * along, Math.cos(angle) * r - Math.sin(angle) * along);
            const done = table.phase === 'settled' && h.result;
            put(p.x, TABLE.height + 0.04, p.z, done ? RESULT[h.result!] : `${h.total}`, `total${done && h.paid > h.bet ? ' good' : done && h.paid === 0 ? ' bad' : ''}`);
          }));
          if (table.dealer.cards.length > 0 && table.phase !== 'dealing') {
            const p = beside(info, 0, CARD_SPOTS.dealer.z - 0.22);
            put(p.x, TABLE.height + 0.05, p.z, table.dealer.cards.includes(null) ? `${table.dealer.total} + ?` : `${table.dealer.total}`, 'total');
          }
          table.seats.forEach((s) => {
            const at = s && players.entries.get(s.id)?.state;
            if (s && at) put(at.x, at.y + 1.78, at.z, `${s.name}${s.bot ? ' (bot)' : ''}  ${number.format(s.chips)}`, s.bot ? 'name bot' : 'name');
          });
        }
      } else if (seat?.kind === 'poker') {
        const table = poker[seat.table];
        const info = POKER_TABLES.find((t) => t.id === seat.table)!;
        table?.seats.forEach((s, i) => {
          if (!s) return;
          const at = players.entries.get(s.id)?.state;
          if (at && i !== seat.seat) put(at.x, at.y + 1.78, at.z, `${s.name}${s.bot ? ' (bot)' : ''}  ${number.format(s.stack)}`, s.bot ? 'name bot' : 'name', true);
          const near = pokerPlace(i, s.folded ? 0.8 : 1.0);
          const spot = beside(info, near.x, near.z);
          const word = s.won > 0 ? `Wins ${number.format(s.won)}` : table.phase === 'showdown' && s.best ? s.best : s.said;
          if (word && i !== seat.seat) put(spot.x, TABLE.height + 0.06, spot.z, word, `total${s.won > 0 ? ' good' : s.folded ? ' bad' : ''}`);
          if (s.bet > 0) {
            const chips = pokerPlace(i, POKER_SPOTS.bet - 0.02, 0.19);
            const p = beside(info, chips.x, chips.z);
            put(p.x, TABLE.height + 0.05, p.z, number.format(s.bet), 'total');
          }
        });
        if (table && table.pot > 0) {
          const p = beside(info, POT.x, POT.z + 0.13);
          put(p.x, TABLE.height + 0.05, p.z, `Pot ${number.format(table.pot)}`, 'total good');
        }
      } else if (seat === null) {
        const near: { d: number; x: number; y: number; z: number; text: string; bot: boolean }[] = [];
        for (const [id, { state, profile }] of players.entries) {
          // The strolling extras have no name to show: they aren't playing.
          if (id === LOCAL_ID || id.startsWith('walker')) continue;
          const d = Math.hypot(state.x - camera.position.x, state.z - camera.position.z);
          if (d < 11) near.push({ d, x: state.x, y: state.y + (state.seat === undefined ? 2.12 : 1.85), z: state.z, text: profile.bot && id.startsWith('bot') ? `${profile.username} (bot)` : profile.username, bot: profile.bot === true });
        }
        near.sort((a, b) => a.d - b.d);
        for (const n of near.slice(0, 14)) put(n.x, n.y, n.z, n.text, n.bot ? 'name bot' : 'name');
      }
    }
    for (let i = used; i < layer.tags.length; i++) layer.tags[i]!.el.style.display = 'none';
  }, FRAME.world);
  return null;
}
