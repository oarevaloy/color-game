export interface PlayerCustomProfile {
  name: string;
  color: string;
  avatarEmoji: string;
}

export const AVATAR_CHOICES = [
  '🎨',
  '🦊',
  '🦉',
  '🐸',
  '🐝',
  '🐙',
  '🦄',
  '🐼',
  '🦋',
  '🦖',
  '🐱',
  '🚀',
] as const;

export const PIN_COLOR_CHOICES = [
  { hex: '#D95D39', label: 'Terracota' },
  { hex: '#1D4ED8', label: 'Cobalto' },
  { hex: '#1D7A6C', label: 'Esmeralda' },
  { hex: '#9333EA', label: 'Amatista' },
  { hex: '#C98A1C', label: 'Ámbar' },
  { hex: '#DB2777', label: 'Frambuesa' },
  { hex: '#0891B2', label: 'Laguna' },
  { hex: '#4F46E5', label: 'Índigo' },
  { hex: '#15803D', label: 'Bosque' },
  { hex: '#18181B', label: 'Tinta' },
] as const;

const STORAGE_KEY = 'loyola_player_profile_v1';

export function getDefaultProfile(): PlayerCustomProfile {
  const randomAvatar =
    AVATAR_CHOICES[Math.floor(Math.random() * AVATAR_CHOICES.length)];
  const randomColor =
    PIN_COLOR_CHOICES[Math.floor(Math.random() * PIN_COLOR_CHOICES.length)].hex;

  return {
    name: '',
    color: randomColor,
    avatarEmoji: randomAvatar,
  };
}

export function loadSavedProfile(): PlayerCustomProfile {
  if (typeof window === 'undefined') return getDefaultProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerCustomProfile>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name.slice(0, 18) : '',
      color:
        typeof parsed.color === 'string' && parsed.color.startsWith('#')
          ? parsed.color
          : PIN_COLOR_CHOICES[0].hex,
      avatarEmoji:
        typeof parsed.avatarEmoji === 'string' && parsed.avatarEmoji
          ? parsed.avatarEmoji
          : AVATAR_CHOICES[0],
    };
  } catch {
    return getDefaultProfile();
  }
}

export function saveProfile(profile: PlayerCustomProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignorar si el navegador bloquea localStorage
  }
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 4): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

/**
 * Lee el código de sala desde el enlace (#sala=XXXX, ?sala=XXXX o #r=RXXXX).
 */
export function readInviteRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';

  const hash = window.location.hash.replace(/^#/, '');
  const hashParams = new URLSearchParams(hash);
  const salaHash = hashParams.get('sala');
  if (salaHash) return normalizeRoomCode(salaHash);

  const legacyR = hashParams.get('r');
  if (legacyR) {
    // El formato interno de Playroom antepone una "R" al código en #r=
    const stripped = legacyR.startsWith('R') && legacyR.length > 4 ? legacyR.slice(1) : legacyR;
    return normalizeRoomCode(stripped);
  }

  const queryParams = new URLSearchParams(window.location.search);
  const salaQuery = queryParams.get('sala');
  if (salaQuery) return normalizeRoomCode(salaQuery);

  return '';
}

export function buildInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return '';
  const clean = normalizeRoomCode(roomCode);
  const base = `${window.location.origin}${window.location.pathname}`;
  return clean ? `${base}#sala=${clean}` : base;
}

export function syncRoomCodeToUrl(roomCode: string | null): void {
  if (typeof window === 'undefined' || !roomCode) return;
  const targetHash = `#sala=${normalizeRoomCode(roomCode)}`;
  if (window.location.hash !== targetHash) {
    window.history.replaceState(null, '', `${window.location.pathname}${targetHash}`);
  }
}

export function clearLegacyPlayroomHash(): void {
  if (typeof window === 'undefined') return;
  if (window.location.hash.includes('r=')) {
    const code = readInviteRoomCodeFromUrl();
    const next = code ? `${window.location.pathname}#sala=${code}` : window.location.pathname;
    window.history.replaceState(null, '', next);
  }
}
