import { getApp, getApps, initializeApp } from 'firebase/app';
import { getDatabase, type Database } from 'firebase/database';
import {
  INITIAL_MATCH_STATE,
  type BotParticipant,
  type MatchState,
  type PlayerMarker,
  type RoundScoreSummary,
} from './types';

export const FIREBASE_DATABASE_URL =
  import.meta.env.VITE_FIREBASE_DATABASE_URL ||
  'https://color-game-e66bf-default-rtdb.firebaseio.com';

const app = getApps().length
  ? getApp()
  : initializeApp({
      databaseURL: FIREBASE_DATABASE_URL,
    });

export const db: Database = getDatabase(app);

const TAB_ID_KEY = 'loyola_tab_player_id_v1';

/**
 * ID estable por pestaña (sessionStorage):
 * - Dos pestañas en el mismo navegador son 2 jugadores distintos.
 * - Recargar la página o despertar el celular bloqueado conserva tu mismo asiento y puntos.
 */
export function getOrCreateTabPlayerId(): string {
  if (typeof window === 'undefined') {
    return `p_${Math.random().toString(36).slice(2, 10)}`;
  }
  try {
    const existing = window.sessionStorage.getItem(TAB_ID_KEY);
    if (existing) return existing;
    const fresh =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `p_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
        : `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(TAB_ID_KEY, fresh);
    return fresh;
  } catch {
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

function toArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (val && typeof val === 'object') {
    return Object.values(val as Record<string, T>);
  }
  return [];
}

function toRecord<T>(val: unknown): Record<string, T> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, T>;
  }
  return {};
}

/**
 * Firebase Realtime Database omite arreglos y objetos vacíos al guardar JSON.
 * Esta función rehidrata todos los campos faltantes para garantizar un MatchState válido.
 */
export function hydrateMatchState(raw: unknown): MatchState {
  if (!raw || typeof raw !== 'object') {
    return INITIAL_MATCH_STATE;
  }

  const r = raw as Partial<MatchState> & {
    lastSummary?: Partial<RoundScoreSummary> | null;
  };

  const hydratedSummary: RoundScoreSummary | null = r.lastSummary
    ? {
        turnNumber: r.lastSummary.turnNumber ?? 1,
        cueGiverId: r.lastSummary.cueGiverId ?? '',
        targetCellId: r.lastSummary.targetCellId ?? '',
        cue1: r.lastSummary.cue1 ?? '',
        cue2: r.lastSummary.cue2 ?? '',
        pointsAwarded: toRecord<number>(r.lastSummary.pointsAwarded),
        exactHits: toArray<string>(r.lastSummary.exactHits),
        frameHits: toArray<string>(r.lastSummary.frameHits),
        outerHits: toArray<string>(r.lastSummary.outerHits),
      }
    : null;

  return {
    phase: r.phase ?? 'setup',
    settings: {
      roundsPerPlayer: r.settings?.roundsPerPlayer ?? INITIAL_MATCH_STATE.settings.roundsPerPlayer,
      turnMode: r.settings?.turnMode ?? INITIAL_MATCH_STATE.settings.turnMode,
    },
    bots: toArray<BotParticipant>(r.bots),
    playerOrder: toArray<string>(r.playerOrder),
    turnIndex: r.turnIndex ?? 0,
    totalTurns: r.totalTurns ?? 0,
    cueGiverId: r.cueGiverId ?? '',
    cardChoices: toArray<string>(r.cardChoices),
    targetCellId: r.targetCellId ?? null,
    cue1: r.cue1 ?? '',
    cue2: r.cue2 ?? '',
    guessQueue: toArray<string>(r.guessQueue),
    activeGuesserIndex: r.activeGuesserIndex ?? 0,
    markers: toArray<PlayerMarker>(r.markers),
    scores: toRecord<number>(r.scores),
    exactHitCounts: toRecord<number>(r.exactHitCounts),
    cueGiverPoints: toRecord<number>(r.cueGiverPoints),
    lastSummary: hydratedSummary,
    usedTargets: toArray<string>(r.usedTargets),
  };
}

/**
 * Elimina valores `undefined` antes de escribir en Firebase RTDB.
 */
export function sanitizeForFirebase<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
