/**
 * Data-driven catalog. Loads every JSON file once and answers queries filtered
 * by the player's enabled content packs. Nothing else in the codebase reads the
 * raw JSON directly, so swapping to a remote catalog later is a one-file change.
 */
import packsJson from '../data/packs.json';
import itemsJson from '../data/items.json';
import surfacesJson from '../data/surfaces.json';
import partsJson from '../data/characterParts.json';
import locationsJson from '../data/locations.json';
import jobsJson from '../data/jobs.json';
import type {
  CharacterParts, ItemDef, JobDef, LocationDef, PackDef, PackId, RoomDef, SurfaceStyle,
} from '../data/schemas';

export const packs = packsJson as PackDef[];
export const items = itemsJson as ItemDef[];
export const wallpapers = surfacesJson.wallpapers as SurfaceStyle[];
export const floors = surfacesJson.floors as SurfaceStyle[];
export const parts = partsJson as unknown as CharacterParts;
export const locations = locationsJson as LocationDef[];
export const jobs = jobsJson as JobDef[];

const itemIndex = new Map(items.map((i) => [i.id, i]));
const roomIndex = new Map<string, { room: RoomDef; location: LocationDef }>();
for (const location of locations) for (const room of location.rooms) roomIndex.set(room.id, { room, location });

export const getItem = (id: string): ItemDef | undefined => itemIndex.get(id);
export const getRoom = (id: string) => roomIndex.get(id);
export const getLocation = (id: string) => locations.find((l) => l.id === id);

export function packEnabled(pack: PackId | undefined, enabled: PackId[]): boolean {
  if (!pack) return true;
  const def = packs.find((p) => p.id === pack);
  return !!def?.core || enabled.includes(pack);
}

/** Items available in a location's drawer, honouring packs, location limits and gift unlocks. */
export function drawerItems(locationId: string, category: string, enabled: PackId[], unlocked: string[]): ItemDef[] {
  return items.filter((i) =>
    i.category === category &&
    packEnabled(i.pack, enabled) &&
    (!i.locations || i.locations.includes(locationId)) &&
    (!i.giftOnly || unlocked.includes(i.id)),
  );
}

/** Pool of things a mystery box / daily present can contain. */
export function rewardPool(enabled: PackId[]): ItemDef[] {
  return items.filter((i) =>
    packEnabled(i.pack, enabled) &&
    (i.giftOnly || ['toys', 'food', 'wear', 'holiday', 'valentine', 'easter', 'candy', 'seasons'].includes(i.category)) &&
    i.tap !== 'unwrap' && i.layer === 'small',
  );
}

export const surfacesFor = (list: SurfaceStyle[], enabled: PackId[]) => list.filter((s) => packEnabled(s.pack, enabled));
export const cssFor = (list: SurfaceStyle[], id: string) => (list.find((s) => s.id === id) ?? list[0]).css;

export const categoryLabels: Record<string, string> = {
  bedroom: '🛏️ Bedroom', living: '🛋️ Lounge', kitchen: '🍳 Kitchen', nursery: '🍼 Nursery', bath: '🛁 Bath',
  food: '🍰 Food', toys: '🧸 Toys', tech: '📱 Tech', wear: '🎒 Wear', beauty: '💄 Beauty', lights: '💡 Lights',
  decor: '🖼️ Décor', holiday: '🎄 Christmas', valentine: '💝 Valentine', easter: '🐣 Easter', seasons: '🍂 Seasons',
  gifts: '🎁 My Gifts', classroom: '🏫 Classroom', supplies: '✏️ Supplies', grade: '⭐ This Grade', lab: '🧪 Lab',
  mystery: '🎁 Mystery', shop: '🛍️ Shop', candy: '🍭 Candy', airport: '✈️ Airport', hotel: '🏨 Hotel',
};

/** Which pack (if any) a drawer category belongs to, so seasonal tabs hide with their pack. */
export const categoryPack: Record<string, PackId> = { holiday: 'christmas', valentine: 'valentine', easter: 'easter', seasons: 'seasons' };

/** On-stage footprint of an item in logical pixels (shared by renderer and save-state logic). */
export function itemBox(item: ItemDef): { w: number; h: number } {
  const s = item.size;
  switch (item.render) {
    case 'rug': return { w: s * 2.6, h: s * 0.55 };
    case 'board': return { w: s * 1.7, h: s };
    case 'window': return { w: s * 1.25, h: s };
    case 'beaker': return { w: s * 0.75, h: s };
    case 'table': return { w: s * 1.8, h: s };
    case 'shelf': return { w: s * 0.9, h: s };
    case 'machine': return { w: s * 0.72, h: s };
    default: return { w: s, h: s };
  }
}

