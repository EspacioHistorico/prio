import type { DragonKind, LaneId, TurretTier } from '../../../shared/types.js';

export interface RawLiveEvent {
  EventID?: number;
  EventName: string;
  EventTime: number;
  KillerName?: string;
  VictimName?: string;
  Assisters?: string[];
  TurretKilled?: string;
  InhibKilled?: string;
  DragonType?: string;
  Stolen?: string | boolean;
  Acer?: string;
  AcingTeam?: 'ORDER' | 'CHAOS';
  KillStreak?: number;
}

export interface ParsedStructureId {
  ownerTeam: 'ORDER' | 'CHAOS';
  lane: LaneId | null;
  tier: TurretTier | null;
}

const OLD_TURRET = /^Turret_T([12])_([LCR])_(\d{2})(?:_[A-Z])?$/;
const NEW_TURRET = /^Turret_T(Order|Chaos)_L(\d)_P(\d+)_\d+$/i;
const OLD_INHIB = /^Barracks_T([12])_([LCR])(\d)/;
const NEW_INHIB = /^Barracks_T(Order|Chaos)_L(\d)/i;

const warnedUnknownIds = new Set<string>();

export function warnUnknownStructureOnce(id: string): void {
  const clean = (id || '').trim();
  if (!clean || warnedUnknownIds.has(clean)) return;
  warnedUnknownIds.add(clean);
  console.warn(`[liveEvents] Identificador de estructura no reconocido: ${clean}`);
}

export function normalizeName(raw?: string): string {
  if (!raw) return '';
  const hashIdx = raw.indexOf('#');
  const base = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
  return base.trim().toLowerCase();
}

export function parseDragonKind(raw?: string): DragonKind {
  const key = (raw || '').trim().toLowerCase();
  if (
    key === 'fire' ||
    key === 'water' ||
    key === 'air' ||
    key === 'earth' ||
    key === 'hextech' ||
    key === 'chemtech' ||
    key === 'elder'
  ) {
    return key;
  }
  return 'unknown';
}

export function parseStolen(raw?: string | boolean): boolean {
  if (typeof raw === 'boolean') return raw;
  return String(raw ?? '').trim().toLowerCase() === 'true';
}

export function parseTurretId(id?: string): ParsedStructureId | null {
  if (!id) return null;
  const oldMatch = id.match(OLD_TURRET);
  if (oldMatch) {
    const ownerTeam: 'ORDER' | 'CHAOS' = oldMatch[1] === '1' ? 'ORDER' : 'CHAOS';
    const laneCode = oldMatch[2];
    const num = oldMatch[3];
    let lane: LaneId | null = null;
    let tier: TurretTier | null = null;

    if (laneCode === 'L') {
      lane = 'TOP';
      tier = num === '03' ? 'outer' : num === '02' ? 'inner' : num === '01' ? 'inhibitor' : null;
    } else if (laneCode === 'R') {
      lane = 'BOT';
      tier = num === '03' ? 'outer' : num === '02' ? 'inner' : num === '01' ? 'inhibitor' : null;
    } else if (laneCode === 'C') {
      if (num === '05') {
        lane = 'MID';
        tier = 'outer';
      } else if (num === '04') {
        lane = 'MID';
        tier = 'inner';
      } else if (num === '03') {
        lane = 'MID';
        tier = 'inhibitor';
      } else if (num === '01' || num === '02') {
        lane = null;
        tier = 'nexus';
      } else if (num === '06') {
        lane = 'TOP';
        tier = 'inhibitor';
      } else if (num === '07') {
        lane = 'BOT';
        tier = 'inhibitor';
      }
    }
    return { ownerTeam, lane, tier };
  }

  const newMatch = id.match(NEW_TURRET);
  if (newMatch) {
    const ownerTeam: 'ORDER' | 'CHAOS' =
      newMatch[1].toLowerCase() === 'order' ? 'ORDER' : 'CHAOS';
    const laneDigit = newMatch[2];
    // L1 = MID confirmado en documentación comunitaria; L0/L2 y P* quedan null hasta captura real.
    const lane: LaneId | null = laneDigit === '1' ? 'MID' : null;
    return { ownerTeam, lane, tier: null };
  }

  return null;
}

export function parseInhibId(id?: string): ParsedStructureId | null {
  if (!id) return null;
  const oldMatch = id.match(OLD_INHIB);
  if (oldMatch) {
    const ownerTeam: 'ORDER' | 'CHAOS' = oldMatch[1] === '1' ? 'ORDER' : 'CHAOS';
    const laneCode = oldMatch[2];
    const lane: LaneId | null =
      laneCode === 'L' ? 'TOP' : laneCode === 'C' ? 'MID' : laneCode === 'R' ? 'BOT' : null;
    return { ownerTeam, lane, tier: 'inhibitor' };
  }

  const newMatch = id.match(NEW_INHIB);
  if (newMatch) {
    const ownerTeam: 'ORDER' | 'CHAOS' =
      newMatch[1].toLowerCase() === 'order' ? 'ORDER' : 'CHAOS';
    const laneDigit = newMatch[2];
    const lane: LaneId | null = laneDigit === '1' ? 'MID' : null;
    return { ownerTeam, lane, tier: 'inhibitor' };
  }

  return null;
}

function eventKey(ev: RawLiveEvent): string {
  return [
    ev.EventName || '',
    normalizeName(ev.KillerName),
    normalizeName(ev.VictimName),
    ev.TurretKilled || '',
    ev.InhibKilled || '',
    (ev.DragonType || '').trim().toLowerCase(),
    ev.AcingTeam || '',
    ev.KillStreak !== undefined ? String(ev.KillStreak) : '',
  ].join('|');
}

function dedupWindow(ev: RawLiveEvent): number {
  if (ev.EventName === 'TurretKilled') {
    const parsed = parseTurretId(ev.TurretKilled);
    if (
      parsed &&
      (parsed.tier === 'outer' || parsed.tier === 'inner' || parsed.tier === 'inhibitor')
    ) {
      return Infinity;
    }
    return 60;
  }
  if (ev.EventName === 'InhibKilled') {
    return 60;
  }
  return 1.5;
}

export class LiveEventLedger {
  private accepted: RawLiveEvent[] = [];
  private lastGameTime = -1;
  private rosterKey = '';

  public reset(): void {
    this.accepted = [];
    this.lastGameTime = -1;
    this.rosterKey = '';
  }

  public ingest(raw: RawLiveEvent[], gameTime: number, rosterKey: string): RawLiveEvent[] {
    if (rosterKey !== this.rosterKey || gameTime < this.lastGameTime - 5) {
      this.accepted = [];
    }
    this.rosterKey = rosterKey;
    this.lastGameTime = gameTime;

    const valid = (raw || []).filter(
      (ev): ev is RawLiveEvent =>
        Boolean(ev && typeof ev.EventName === 'string' && ev.EventName.trim().length > 0) &&
        typeof ev.EventTime === 'number' &&
        Number.isFinite(ev.EventTime)
    );

    const sortedIncoming = [...valid].sort((a, b) => a.EventTime - b.EventTime);
    for (const ev of sortedIncoming) {
      const key = eventKey(ev);
      const win = dedupWindow(ev);
      const isDup = this.accepted.some(
        (existing) =>
          eventKey(existing) === key &&
          Math.abs(existing.EventTime - ev.EventTime) <= win
      );
      if (!isDup) {
        this.accepted.push(ev);
      }
    }

    this.accepted.sort((a, b) => a.EventTime - b.EventTime);
    return [...this.accepted];
  }
}
