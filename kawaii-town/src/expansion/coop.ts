/**
 * Join a Friend — co-op architecture.
 *
 * The game syncs through a tiny message protocol over a pluggable Transport:
 *   hello      → newcomer asks for the host's world
 *   world      → full state snapshot (rooms, characters, env)
 *   room       → one room's full state after any local change
 *   live       → in-flight drag position (60 Hz, not persisted)
 *   env        → time / weather change
 *   characters → character roster after creator edits
 *
 * Phase 1 ships `BroadcastChannelTransport` so two tabs / windows on the same
 * device can share a room code instantly with zero servers. A production build
 * swaps in `WebSocketTransport` (sketched below) pointing at a relay server
 * that fans messages out per room code; nothing else changes.
 */
import type { CharacterDef, GameState, RoomState, TimeOfDay, Weather } from '../data/schemas';
import { store } from '../engine/store';

export type CoopMessage =
  | { t: 'hello'; from: string }
  | { t: 'world'; from: string; to: string; state: Pick<GameState, 'rooms' | 'characters' | 'time' | 'weather'> }
  | { t: 'room'; from: string; room: RoomState }
  | { t: 'live'; from: string; roomId: string; uid: string; x: number; y: number }
  | { t: 'env'; from: string; time: TimeOfDay; weather: Weather }
  | { t: 'characters'; from: string; characters: CharacterDef[] }
  | { t: 'presence'; from: string; name: string; roomId: string };

export interface Transport {
  send(msg: CoopMessage): void;
  onMessage(fn: (msg: CoopMessage) => void): void;
  close(): void;
}

export class BroadcastChannelTransport implements Transport {
  private ch: BroadcastChannel;
  constructor(code: string) { this.ch = new BroadcastChannel(`kawaii-town-${code}`); }
  send(msg: CoopMessage) { this.ch.postMessage(msg); }
  onMessage(fn: (msg: CoopMessage) => void) { this.ch.onmessage = (e) => fn(e.data as CoopMessage); }
  close() { this.ch.close(); }
}

/** Expansion hook: same protocol over a relay server (e.g. wss://relay.example/room/CODE). */
export class WebSocketTransport implements Transport {
  private ws: WebSocket;
  private handler: (msg: CoopMessage) => void = () => {};
  private queue: CoopMessage[] = [];
  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.onopen = () => { this.queue.forEach((m) => this.ws.send(JSON.stringify(m))); this.queue = []; };
    this.ws.onmessage = (e) => this.handler(JSON.parse(e.data));
  }
  send(msg: CoopMessage) { this.ws.readyState === WebSocket.OPEN ? this.ws.send(JSON.stringify(msg)) : this.queue.push(msg); }
  onMessage(fn: (msg: CoopMessage) => void) { this.handler = fn; }
  close() { this.ws.close(); }
}

export const makeRoomCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');

class CoopSession {
  code = '';
  peers = new Map<string, { name: string; roomId: string; seen: number }>();
  private me = Math.random().toString(36).slice(2, 8);
  private transport: Transport | null = null;
  private unsub: (() => void) | null = null;
  private lastLive = 0;
  onPeers: () => void = () => {};

  get active() { return !!this.transport; }

  /** `host` keeps its world; a joiner adopts the host's world on first sync. */
  start(code: string, host: boolean, transport: Transport = new BroadcastChannelTransport(code)) {
    this.stop();
    this.code = code;
    this.transport = transport;
    let adopted = host;
    transport.onMessage((m) => {
      if (m.from === this.me) return;
      switch (m.t) {
        case 'hello':
          this.send({ t: 'world', from: this.me, to: m.from, state: { rooms: store.state.rooms, characters: store.state.characters, time: store.state.time, weather: store.state.weather } });
          break;
        case 'world':
          if (m.to !== this.me || adopted) break;
          adopted = true;
          store.state.characters = m.state.characters;
          store.emit({ type: 'characters', source: 'remote' });
          for (const r of Object.values(m.state.rooms)) store.replaceRoom(r, 'remote');
          store.setEnv(m.state.time, m.state.weather, 'remote');
          break;
        case 'room': store.replaceRoom(m.room, 'remote'); break;
        case 'live': store.emit({ type: 'live', roomId: m.roomId, uid: m.uid, x: m.x, y: m.y, source: 'remote' }); break;
        case 'env': store.setEnv(m.time, m.weather, 'remote'); break;
        case 'characters': store.state.characters = m.characters; store.emit({ type: 'characters', source: 'remote' }); break;
        case 'presence': this.peers.set(m.from, { name: m.name, roomId: m.roomId, seen: Date.now() }); this.onPeers(); break;
      }
    });
    this.unsub = store.on((e) => {
      if ('source' in e && e.source === 'remote') return;
      if (e.type === 'room') this.send({ t: 'room', from: this.me, room: store.getRoom(e.roomId) });
      if (e.type === 'env') this.send({ t: 'env', from: this.me, time: store.state.time, weather: store.state.weather });
      if (e.type === 'characters') this.send({ t: 'characters', from: this.me, characters: store.state.characters });
      if (e.type === 'live') {
        const now = performance.now();
        if (now - this.lastLive > 16) { this.lastLive = now; this.send({ t: 'live', from: this.me, roomId: e.roomId, uid: e.uid, x: e.x, y: e.y }); }
      }
    });
    if (!host) this.send({ t: 'hello', from: this.me });
  }

  announce(name: string, roomId: string) { this.send({ t: 'presence', from: this.me, name, roomId }); }

  private send(m: CoopMessage) { this.transport?.send(m); }

  stop() {
    this.unsub?.();
    this.transport?.close();
    this.transport = null;
    this.unsub = null;
    this.code = '';
    this.peers.clear();
  }
}

export const coop = new CoopSession();
