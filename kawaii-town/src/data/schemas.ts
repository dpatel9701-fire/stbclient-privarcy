/**
 * Data schemas for the Kawaii Town catalog.
 *
 * Every piece of content (props, furniture, character parts, rooms, jobs, packs)
 * lives in JSON files next to this one. Adding content = adding JSON rows; the
 * engine never hard-codes item ids except a handful of behaviours keyed by tags.
 */

export type PackId = string;

export interface PackDef {
  id: PackId;
  name: string;
  emoji: string;
  description: string;
  /** Core packs cannot be switched off. */
  core?: boolean;
  defaultEnabled: boolean;
  /** Accent colour used for pack chips in the UI. */
  color: string;
}

export type Layer = 'wall' | 'floor' | 'small';

/** How the item is drawn. `emoji` is the default and covers most props. */
export type RenderKind = 'emoji' | 'board' | 'beaker' | 'window' | 'rug' | 'gift' | 'table' | 'shelf' | 'machine';

/** What happens when the player taps (not drags) the item. */
export type TapAction =
  | 'toggle'      // lamps, TVs, faucets: st.on flips
  | 'board'       // chalk/smart boards: cycle text lines
  | 'unwrap'      // mystery boxes & presents: open into a random reward
  | 'unbox'       // tech boxes: layered unboxing sequence
  | 'dispense'    // daily gift machine
  | 'microscope'  // magnified slide popup
  | 'erupt'       // science volcano / bubble reaction
  | 'music'       // plays a little jingle
  | 'sparkle';    // default bounce + sparkles

export interface ItemDef {
  id: string;
  name: string;
  emoji: string;
  pack: PackId;
  /** Drawer tab the item appears under. */
  category: string;
  layer: Layer;
  /** On-stage height in logical pixels (stage is 1000 × 620). */
  size: number;
  /**
   * Behaviour tags understood by the interaction engine, e.g.
   * seat, bed, crib, surface, food, drink, holdable, wear:back, wear:head,
   * wear:face, makeup:blush:#ff9ebb, hairtool, dye:#c9a7ff, outfit:labcoat,
   * light, baby-toy, tech, container.
   */
  tags: string[];
  tap?: TapAction;
  render?: RenderKind;
  /** Adds a little ribbon bow badge to the prop. */
  bow?: boolean;
  /** CSS hue-rotate in degrees, for pastel recolours of the same emoji. */
  hue?: number;
  /** Text lines for boards; contents table for gifts; colour for beakers. */
  lines?: string[];
  color?: string;
  /** Beakers: primary colours contained (r, y, b). */
  mix?: string;
  /** Surfaces: heights (fraction of item height from the bottom) where small items rest. */
  levels?: number[];
  /** Only obtainable from gifts / mystery boxes (not shown in drawers until unlocked). */
  giftOnly?: boolean;
  /** Restrict the item to these location ids' drawers (omit = everywhere). */
  locations?: string[];
}

export interface SurfaceStyle {
  id: string;
  name: string;
  pack: PackId;
  /** Any CSS `background` value. */
  css: string;
}

export interface PresetPlacement {
  item?: string;
  character?: string;
  x: number;
  y: number;
  st?: Record<string, unknown>;
}

export interface RoomDef {
  id: string;
  name: string;
  emoji: string;
  wallpaper: string;
  floor: string;
  /** Drawer categories offered in this room (first = default tab). */
  drawer: string[];
  preset: PresetPlacement[];
  /** Room starts empty and can be fully redecorated. */
  builder?: boolean;
}

export interface LocationDef {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  /** Position on the world map, in % of map width/height. */
  map: { x: number; y: number };
  color: string;
  status: 'open' | 'preview';
  rooms: RoomDef[];
}

export interface JobDef {
  id: string;
  client: string;
  clientEmoji: string;
  request: string;
  /** Requirements are counted against item tags or categories in the job room. */
  needs: { tag?: string; category?: string; item?: string; count: number; label: string }[];
  wallpaperPack?: PackId;
  reward: string;
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

export type Age = 'baby' | 'toddler' | 'kid' | 'teen' | 'adult';
export type Pose = 'stand' | 'sit' | 'sleep' | 'held' | 'swim';

export interface CharacterDef {
  id: string;
  name: string;
  species: string;
  age: Age;
  skin: string;        // skin tone or fur colour
  pattern: string;     // fur pattern (animals)
  ears: string;        // ear shape override (animals); '' = species default
  hair: string;        // hairstyle id
  hairColor: string;
  highlight: string;   // '' for none
  eyes: string;
  eyeColor: string;
  expression: string;
  blush: string;       // '' for none
  lipstick: string;
  eyeshadow: string;
  sticker: string;
  outfit: string;
  outfitColor: string;
  shoes: string;
  bow: string;         // bow colour, '' for none
  glasses: string;
  hat: string;
  backpack: string;    // backpack colour, '' for none
  collar: string;
  wings: string;
  pack?: PackId;       // set on seasonal presets so they hide with their pack
}

export interface SpeciesDef {
  id: string;
  name: string;
  emoji: string;
  kind: 'human' | 'animal' | 'special';
  defaultSkin: string;
  ears: string;
  pack?: PackId;
}

export interface Option { id: string; name: string; pack?: PackId }
export interface ColorOption { id: string; name?: string; pack?: PackId }

export interface CharacterParts {
  species: SpeciesDef[];
  ages: { id: Age; name: string; scale: number }[];
  skinTones: string[];
  furColors: string[];
  patterns: Option[];
  ears: Option[];
  hairStyles: Option[];
  hairColors: string[];
  eyes: Option[];
  eyeColors: string[];
  expressions: Option[];
  blush: string[];
  lipstick: string[];
  eyeshadow: string[];
  stickers: string[];
  outfits: Option[];
  outfitColors: string[];
  shoes: Option[];
  bows: string[];
  glasses: Option[];
  hats: Option[];
  backpacks: string[];
  collars: string[];
  wings: Option[];
  presets: CharacterDef[];
}

// ---------------------------------------------------------------------------
// Runtime state (persisted)
// ---------------------------------------------------------------------------

export interface Entity {
  uid: string;
  type: 'item' | 'char';
  ref: string;
  x: number;
  y: number;
  z: number;
  parent?: string;
  slot?: 'seat' | 'bed' | 'hand' | 'back' | 'head' | 'face' | 'held' | 'swim';
  st?: Record<string, any>;
}

export interface RoomState {
  id: string;
  wallpaper: string;
  floor: string;
  entities: Entity[];
}

export type TimeOfDay = 'morning' | 'afternoon' | 'sunset' | 'night';
export type Weather = 'sunny' | 'rainy' | 'snowy' | 'rainbow';

export interface GameState {
  version: number;
  characters: CharacterDef[];
  rooms: Record<string, RoomState>;
  time: TimeOfDay;
  weather: Weather;
  enabledPacks: PackId[];
  /** Items unlocked from gifts & mystery boxes. */
  unlocked: string[];
  lastDailyGift: string;
  jobsDone: string[];
  stickers: string[];
  muted: boolean;
  activeJob?: string;
}
