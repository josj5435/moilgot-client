import type { Room, RoomMe } from './api/client';

const storageKey = 'moilgot-recent-rooms';
const historyLimit = 10;
const roomIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RecentRoom = {
  id: string;
  visitedAt: number;
  availableUntil: string;
} & ({ kind: 'STRICT' } | {
  kind: 'LENIENT';
  title: string;
  inviteCode: string;
  expiresAt: string;
  status: Room['status'];
  role: RoomMe['role'];
});

function isDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function parseEntry(value: unknown): RecentRoom | null {
  if (!value || typeof value !== 'object') return null;
  const entry = value as Record<string, unknown>;
  if (typeof entry.id !== 'string' || !roomIdPattern.test(entry.id) || typeof entry.visitedAt !== 'number' ||
    !Number.isFinite(new Date(entry.visitedAt).getTime()) || !isDate(entry.availableUntil)) return null;
  const common = { id: entry.id, visitedAt: entry.visitedAt, availableUntil: entry.availableUntil };
  if (entry.kind === 'STRICT') return { ...common, kind: 'STRICT' };
  if (entry.kind !== 'LENIENT' || typeof entry.title !== 'string' || typeof entry.inviteCode !== 'string' ||
    !/^[A-Z0-9]{5}$/.test(entry.inviteCode) || !isDate(entry.expiresAt) ||
    (entry.status !== 'OPEN' && entry.status !== 'CLOSED') || (entry.role !== 'OWNER' && entry.role !== 'PARTICIPANT')) return null;
  return { ...common, kind: 'LENIENT', title: entry.title, inviteCode: entry.inviteCode, expiresAt: entry.expiresAt,
    status: entry.status, role: entry.role };
}

function saveRecentRooms(rooms: RecentRoom[]) {
  try { localStorage.setItem(storageKey, JSON.stringify(rooms)); } catch { /* Browser storage is optional. */ }
}

export function readRecentRooms(now = Date.now()): RecentRoom[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    const rooms = data.map(parseEntry).filter((entry): entry is RecentRoom => entry !== null && Date.parse(entry.availableUntil) > now)
      .sort((left, right) => right.visitedAt - left.visitedAt)
      .filter((entry) => { if (seen.has(entry.id)) return false; seen.add(entry.id); return true; })
      .slice(0, historyLimit);
    if (JSON.stringify(rooms) !== raw) saveRecentRooms(rooms);
    return rooms;
  } catch { return []; }
}

export function recordRoomVisit(room: Room, role: RoomMe['role'], visitedAt = Date.now()) {
  const previous = readRecentRooms();
  const existing = previous.find((entry) => entry.id === room.id);
  const common = {
    id: room.id,
    visitedAt: Math.max(visitedAt, existing?.visitedAt ?? 0),
    availableUntil: role === 'OWNER' ? room.retentionExpiresAt : room.expiresAt,
  };
  // Strict room details are retrieved only for the signed-in social account.
  const entry: RecentRoom = room.participantAuthLevel === 'STRICT' ? { ...common, kind: 'STRICT' } : {
    ...common, kind: 'LENIENT', title: room.title, inviteCode: room.inviteCode, expiresAt: room.expiresAt, status: room.status, role,
  };
  const next = previous.filter((item) => item.id !== room.id);
  if (Date.parse(entry.availableUntil) > Date.now()) next.push(entry);
  const recent = next.sort((left, right) => right.visitedAt - left.visitedAt).slice(0, historyLimit);
  if (JSON.stringify(recent) !== JSON.stringify(previous)) saveRecentRooms(recent);
  return recent;
}
