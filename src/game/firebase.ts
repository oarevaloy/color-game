import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  signInAnonymously,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { get, getDatabase, ref, set, type Database } from 'firebase/database';
import type { PlayerCustomProfile } from './profile';
import {
  INITIAL_MATCH_STATE,
  type BotParticipant,
  type MatchState,
  type PlayerMarker,
  type RoundScoreSummary,
} from './types';

export const ALLOWED_HOST_EMAIL = 'osarlo22@gmail.com';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    'color-game-e66bf.firebaseapp.com',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    'https://color-game-e66bf-default-rtdb.firebaseio.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'color-game-e66bf',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'color-game-e66bf.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '666239502718',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:666239502718:web:392373bee8602a4bc58b2f',
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-5TXJN6XW21',
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey.trim());

const app = isFirebaseConfigured
  ? getApps().length
    ? getApp()
    : initializeApp(firebaseConfig)
  : null;

export const db: Database | null = app ? getDatabase(app) : null;
export const auth: Auth | null = app ? getAuth(app) : null;

const MISSING_KEY_ERROR =
  'Falta configurar VITE_FIREBASE_API_KEY para las salas en línea. Puedes jugar en modo Práctica sin conexión.';

const PENDING_CREATE_KEY = 'loyola_pending_create_room_v1';

export function isAuthorizedHostUser(user: User | null): boolean {
  if (!user || user.isAnonymous || !user.email) return false;
  return user.email.toLowerCase() === ALLOWED_HOST_EMAIL.toLowerCase();
}

export function markPendingCreateRoom(pending: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (pending) {
      window.sessionStorage.setItem(PENDING_CREATE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(PENDING_CREATE_KEY);
    }
  } catch {
    // ignorar
  }
}

export function hasPendingCreateRoom(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(PENDING_CREATE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Inicia sesión con Google para el anfitrión autorizado.
 * Si el navegador móvil bloquea ventanas emergentes, usa signInWithRedirect automáticamente.
 */
export async function signInHostWithGoogle(): Promise<User | null> {
  if (!auth) {
    throw new Error(MISSING_KEY_ERROR);
  }

  if (isAuthorizedHostUser(auth.currentUser)) {
    return auth.currentUser;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    if (!isAuthorizedHostUser(result.user)) {
      await signOut(auth);
      throw new Error(
        `Solo el anfitrión autorizado (${ALLOWED_HOST_EMAIL}) puede crear salas nuevas. Si te invitaron, entra con el enlace o código de sala.`
      );
    }
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      markPendingCreateRoom(true);
      await signInWithRedirect(auth, provider);
      return null;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Inicio de sesión con Google cancelado.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'Este dominio aún no está autorizado en Firebase Authentication (Settings → Authorized domains).'
      );
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Activa el proveedor de Google en Firebase Console → Authentication → Sign-in method.'
      );
    }
    throw err instanceof Error ? err : new Error('No se pudo iniciar sesión con Google.');
  }
}

/**
 * Completa un inicio de sesión con Google por redirección (Safari móvil) si existía.
 */
export async function resolveHostRedirectResult(): Promise<User | null> {
  if (!auth) {
    markPendingCreateRoom(false);
    return null;
  }
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    if (!isAuthorizedHostUser(result.user)) {
      markPendingCreateRoom(false);
      await signOut(auth);
      throw new Error(
        `Solo el anfitrión autorizado (${ALLOWED_HOST_EMAIL}) puede crear salas nuevas.`
      );
    }
    return result.user;
  } catch (err) {
    markPendingCreateRoom(false);
    throw err;
  }
}

/**
 * Inicia sesión anónima silenciosa para amigos invitados (sin pantallas de login).
 */
export async function signInGuestAnonymously(): Promise<User> {
  if (!auth) {
    throw new Error(MISSING_KEY_ERROR);
  }
  if (auth.currentUser) {
    return auth.currentUser;
  }
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error(
        'Activa el acceso Anónimo en Firebase Console → Authentication → Sign-in method.'
      );
    }
    throw new Error('No se pudo conectar como invitado. Intenta de nuevo.');
  }
}

export async function signOutCurrentUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

/**
 * Crea una nueva sala en RTDB (las reglas de Firebase solo permiten esto al email del anfitrión).
 */
export async function createHostedRoom(
  roomCode: string,
  hostUid: string,
  profile: PlayerCustomProfile,
  joinedAt = Date.now()
): Promise<void> {
  if (!db) {
    throw new Error(MISSING_KEY_ERROR);
  }
  const now = Date.now();
  const roomRef = ref(db, `rooms/${roomCode}`);
  await set(
    roomRef,
    sanitizeForFirebase({
      createdBy: hostUid,
      createdAt: now,
      match: INITIAL_MATCH_STATE,
      players: {
        [hostUid]: {
          name: profile.name.trim() || 'Anfitrión',
          color: profile.color,
          avatarEmoji: profile.avatarEmoji,
          joinedAt,
          isCreator: true,
          online: true,
          lastSeen: now,
        },
      },
    })
  );
}

/**
 * Verifica que la sala exista (fue creada por el anfitrión) antes de entrar como invitado.
 */
export async function verifyRoomExists(roomCode: string): Promise<boolean> {
  if (!db) {
    throw new Error(MISSING_KEY_ERROR);
  }
  const snap = await get(ref(db, `rooms/${roomCode}/createdBy`));
  return snap.exists();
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
      roundsPerPlayer:
        r.settings?.roundsPerPlayer ?? INITIAL_MATCH_STATE.settings.roundsPerPlayer,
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
