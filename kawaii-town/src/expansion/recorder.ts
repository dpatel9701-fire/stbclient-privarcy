/**
 * Movie Studio / Story Recorder.
 *
 * Records a "film" as a timeline of lightweight frames instead of video:
 *   - a keyframe (full room snapshot) whenever the room changes,
 *   - live drag positions in between (so motion is smooth),
 *   - env changes (time / weather), and
 *   - optional microphone narration via MediaRecorder.
 * Playback re-renders the room from frames in a read-only RoomScene, so films
 * are tiny (KBs), resolution independent and could be shared as JSON.
 *
 * Expansion hooks: camera pans/zoom (add `cam` frames), sticker titles,
 * soundtrack picker, export to WebM via canvas capture.
 */
import type { RoomState, TimeOfDay, Weather } from '../data/schemas';
import { store } from '../engine/store';

export type Frame =
  | { t: number; k: 'room'; room: RoomState }
  | { t: number; k: 'live'; uid: string; x: number; y: number }
  | { t: number; k: 'env'; time: TimeOfDay; weather: Weather };

export interface Film { roomId: string; duration: number; frames: Frame[]; audio?: Blob; startEnv: { time: TimeOfDay; weather: Weather } }

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export const MAX_SECONDS = 60;

export class Recorder {
  private frames: Frame[] = [];
  private start = 0;
  private unsub: (() => void) | null = null;
  private media: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private roomId = '';
  private startEnv = { time: store.state.time, weather: store.state.weather };
  recording = false;

  async begin(roomId: string, withMic: boolean) {
    this.roomId = roomId;
    this.frames = [];
    this.start = performance.now();
    this.startEnv = { time: store.state.time, weather: store.state.weather };
    this.frames.push({ t: 0, k: 'room', room: clone(store.getRoom(roomId)) });
    this.unsub = store.on((e) => {
      const t = performance.now() - this.start;
      if (e.type === 'room' && e.roomId === roomId) this.frames.push({ t, k: 'room', room: clone(store.getRoom(roomId)) });
      if (e.type === 'characters') this.frames.push({ t, k: 'room', room: clone(store.getRoom(roomId)) });
      if (e.type === 'live' && e.roomId === roomId) this.frames.push({ t, k: 'live', uid: e.uid, x: e.x, y: e.y });
      if (e.type === 'env') this.frames.push({ t, k: 'env', time: store.state.time, weather: store.state.weather });
    });
    if (withMic && navigator.mediaDevices?.getUserMedia) {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.media = new MediaRecorder(this.stream);
        this.chunks = [];
        this.media.ondataavailable = (ev) => this.chunks.push(ev.data);
        this.media.start();
      } catch { /* mic denied → silent film */ }
    }
    this.recording = true;
  }

  async end(): Promise<Film> {
    this.unsub?.();
    this.recording = false;
    const duration = performance.now() - this.start;
    let audio: Blob | undefined;
    if (this.media) {
      await new Promise<void>((res) => { this.media!.onstop = () => res(); this.media!.stop(); });
      audio = new Blob(this.chunks, { type: this.media.mimeType });
      this.stream?.getTracks().forEach((t) => t.stop());
      this.media = null;
    }
    return { roomId: this.roomId, duration, frames: this.frames, audio, startEnv: this.startEnv };
  }

  elapsed() { return (performance.now() - this.start) / 1000; }
}

/**
 * Plays a film by feeding frames to callbacks. Returns a stop function.
 */
export function playFilm(film: Film, cb: { room: (r: RoomState) => void; live: (uid: string, x: number, y: number) => void; env: (t: TimeOfDay, w: Weather) => void; done: () => void; progress: (p: number) => void }) {
  let i = 0;
  let audioEl: HTMLAudioElement | null = null;
  if (film.audio) { audioEl = new Audio(URL.createObjectURL(film.audio)); audioEl.play().catch(() => {}); }
  cb.env(film.startEnv.time, film.startEnv.weather);
  const t0 = performance.now();
  let raf = 0;
  const tick = () => {
    const t = performance.now() - t0;
    while (i < film.frames.length && film.frames[i].t <= t) {
      const f = film.frames[i++];
      if (f.k === 'room') cb.room(clone(f.room));
      else if (f.k === 'live') cb.live(f.uid, f.x, f.y);
      else cb.env(f.time, f.weather);
    }
    cb.progress(Math.min(1, t / film.duration));
    if (t < film.duration) raf = requestAnimationFrame(tick); else cb.done();
  };
  raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); audioEl?.pause(); };
}
