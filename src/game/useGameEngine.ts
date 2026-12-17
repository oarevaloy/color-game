import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { joinRoom, type Room, type SharedState, type UserState } from 'trystero';
import {
  AVATAR_CHOICES,
  PIN_COLOR_CHOICES,
  syncRoomCodeToUrl,
  type PlayerCustomProfile,
} from './profile';
import { BOT_ROSTER, generateBotClues, generateBotGuess } from './rules';
import { soundFx } from './sound';
import {
  advanceToNextTurn,
  applyCue1,
  applyCue2,
  applyGuess,
  createStartedMatch,
  finalizeTurn,
  resetMatchToSetup,
  updateMatchSettings,
} from './transitions';
import {
  INITIAL_MATCH_STATE,
  type BotParticipant,
  type GameSettings,
  type MatchState,
  type UnifiedPlayer,
} from './types';

export interface GameEngine {
  mode: 'online' | 'practice';
  roomCode: string | null;
  connectionNote: string | null;
  match: MatchState;
  players: UnifiedPlayer[];
  me: UnifiedPlayer | null;
  isHost: boolean;
  isMyTurnToGiveCue: boolean;
  isMyTurnToGuess: boolean;
  activeGuesserId: string | null;
  canSeeSecretTarget: boolean;
  updateMyProfile: (patch: Partial<PlayerCustomProfile>) => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  addBot: () => void;
  removeBot: (botId: string) => void;
  startGame: () => void;
  submitCue1: (targetCellId: string, cue1: string) => void;
  submitGuess: (cellId: string) => void;
  submitCue2: (cue2: string) => void;
  skipCue2: () => void;
  nextTurn: () => void;
  playAgain: () => void;
}

interface UserPresence extends PlayerCustomProfile {
  joinedAt: number;
  isCreator: boolean;
}

const APP_ID = 'loyola-color-game-v1';

function useSharedEngineController(params: {
  mode: 'online' | 'practice';
  roomCode: string | null;
  connectionNote: string | null;
  match: MatchState;
  commitMatch: (next: MatchState) => void;
  players: UnifiedPlayer[];
  myId: string;
  isHost: boolean;
  updateMyProfile: (patch: Partial<PlayerCustomProfile>) => void;
}): GameEngine {
  const {
    mode,
    roomCode,
    connectionNote,
    match,
    commitMatch,
    players,
    myId,
    isHost,
    updateMyProfile,
  } = params;

  const matchRef = useRef(match);
  const playersRef = useRef(players);

  useEffect(() => {
    matchRef.current = match;
    playersRef.current = players;
  }, [match, players]);

  const me = useMemo(
    () => players.find((p) => p.id === myId) ?? null,
    [players, myId]
  );

  const activeGuesserId = useMemo(() => {
    if (match.phase !== 'guess1' && match.phase !== 'guess2') return null;
    if (match.settings.turnMode === 'sequential') {
      return match.guessQueue[match.activeGuesserIndex] ?? null;
    }
    return null;
  }, [match.phase, match.settings.turnMode, match.guessQueue, match.activeGuesserIndex]);

  const isMyTurnToGiveCue = useMemo(() => {
    return (
      (match.phase === 'cue1' || match.phase === 'cue2') &&
      match.cueGiverId === myId
    );
  }, [match.phase, match.cueGiverId, myId]);

  const isMyTurnToGuess = useMemo(() => {
    if (match.phase !== 'guess1' && match.phase !== 'guess2') return false;
    if (match.cueGiverId === myId) return false;
    const round: 1 | 2 = match.phase === 'guess1' ? 1 : 2;
    const alreadyPlaced = match.markers.some(
      (m) => m.playerId === myId && m.round === round
    );
    if (alreadyPlaced) return false;
    if (match.settings.turnMode === 'sequential') {
      return activeGuesserId === myId;
    }
    return match.guessQueue.includes(myId);
  }, [
    match.phase,
    match.cueGiverId,
    match.markers,
    match.settings.turnMode,
    match.guessQueue,
    activeGuesserId,
    myId,
  ]);

  const canSeeSecretTarget =
    match.phase === 'reveal' ||
    match.phase === 'gameover' ||
    match.cueGiverId === myId;

  // Audio feedback cuando cambia la fase o llega tu turno
  const prevTurnSignalRef = useRef<string>('');
  useEffect(() => {
    const signal = `${match.phase}:${match.turnIndex}:${isMyTurnToGiveCue}:${isMyTurnToGuess}`;
    if (signal === prevTurnSignalRef.current) return;
    prevTurnSignalRef.current = signal;

    if (match.phase === 'reveal') {
      soundFx.playReveal();
    } else if (isMyTurnToGiveCue || isMyTurnToGuess) {
      soundFx.playYourTurn();
    }
  }, [match.phase, match.turnIndex, isMyTurnToGiveCue, isMyTurnToGuess]);

  const updateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      if (!isHost) return;
      commitMatch(updateMatchSettings(matchRef.current, patch));
    },
    [isHost, commitMatch]
  );

  const addBot = useCallback(() => {
    if (!isHost) return;
    const cur = matchRef.current;
    const existingIds = new Set(cur.bots.map((b) => b.id));
    const nextBot: BotParticipant | undefined = BOT_ROSTER.find(
      (b) => !existingIds.has(b.id)
    );
    if (!nextBot) return;
    commitMatch({ ...cur, bots: [...cur.bots, nextBot] });
  }, [isHost, commitMatch]);

  const removeBot = useCallback(
    (botId: string) => {
      if (!isHost) return;
      const cur = matchRef.current;
      commitMatch({ ...cur, bots: cur.bots.filter((b) => b.id !== botId) });
    },
    [isHost, commitMatch]
  );

  const startGame = useCallback(() => {
    if (!isHost) return;
    const ids = playersRef.current.map((p) => p.id);
    if (ids.length < 2) return;
    commitMatch(createStartedMatch(matchRef.current, ids));
  }, [isHost, commitMatch]);

  const submitCue1 = useCallback(
    (targetCellId: string, cue1: string) => {
      const cur = matchRef.current;
      if (cur.phase !== 'cue1' || cur.cueGiverId !== myId) return;
      soundFx.playCueSubmitted();
      commitMatch(applyCue1(cur, targetCellId, cue1));
    },
    [myId, commitMatch]
  );

  const submitGuess = useCallback(
    (cellId: string) => {
      const cur = matchRef.current;
      const activeIds = new Set(playersRef.current.map((p) => p.id));
      const next = applyGuess(cur, myId, cellId, activeIds);
      if (next !== cur) {
        soundFx.playPlaceMarker();
        commitMatch(next);
      }
    },
    [myId, commitMatch]
  );

  const submitCue2 = useCallback(
    (cue2: string) => {
      const cur = matchRef.current;
      if (cur.phase !== 'cue2' || cur.cueGiverId !== myId) return;
      soundFx.playCueSubmitted();
      commitMatch(applyCue2(cur, cue2));
    },
    [myId, commitMatch]
  );

  const skipCue2 = useCallback(() => {
    const cur = matchRef.current;
    if (cur.phase !== 'cue2' || cur.cueGiverId !== myId) return;
    commitMatch(finalizeTurn(cur));
  }, [myId, commitMatch]);

  const nextTurn = useCallback(() => {
    const cur = matchRef.current;
    if (cur.phase !== 'reveal') return;
    if (!isHost && cur.cueGiverId !== myId) return;
    const ids = playersRef.current.map((p) => p.id);
    commitMatch(advanceToNextTurn(cur, ids));
  }, [isHost, myId, commitMatch]);

  const playAgain = useCallback(() => {
    if (!isHost) return;
    commitMatch(resetMatchToSetup(matchRef.current));
  }, [isHost, commitMatch]);

  // Solo el anfitrión automatiza bots y maneja desconexiones a mitad de turno
  useEffect(() => {
    if (!isHost) return;
    const cur = match;
    if (cur.phase === 'setup' || cur.phase === 'reveal' || cur.phase === 'gameover') {
      return;
    }

    const activeIds = new Set(players.map((p) => p.id));
    const botIds = new Set(cur.bots.map((b) => b.id));

    if (
      (cur.phase === 'cue1' || cur.phase === 'cue2') &&
      !activeIds.has(cur.cueGiverId)
    ) {
      const timer = window.setTimeout(() => {
        const latest = matchRef.current;
        if (latest.phase === 'cue2') {
          commitMatch(finalizeTurn(latest));
        } else if (latest.phase === 'cue1') {
          commitMatch(advanceToNextTurn(latest, playersRef.current.map((p) => p.id)));
        }
      }, 900);
      return () => window.clearTimeout(timer);
    }

    if (cur.phase === 'cue1' && botIds.has(cur.cueGiverId)) {
      const timer = window.setTimeout(() => {
        const latest = matchRef.current;
        if (latest.phase !== 'cue1' || !botIds.has(latest.cueGiverId)) return;
        const chosen =
          latest.cardChoices[Math.floor(Math.random() * latest.cardChoices.length)] || 'H15';
        const { cue1 } = generateBotClues(chosen);
        commitMatch(applyCue1(latest, chosen, cue1));
      }, 1250);
      return () => window.clearTimeout(timer);
    }

    if (cur.phase === 'cue2' && botIds.has(cur.cueGiverId)) {
      const timer = window.setTimeout(() => {
        const latest = matchRef.current;
        if (latest.phase !== 'cue2' || !botIds.has(latest.cueGiverId)) return;
        const { cue2 } = generateBotClues(latest.targetCellId || 'H15');
        commitMatch(applyCue2(latest, cue2));
      }, 1250);
      return () => window.clearTimeout(timer);
    }

    if (cur.phase === 'guess1' || cur.phase === 'guess2') {
      const round: 1 | 2 = cur.phase === 'guess1' ? 1 : 2;
      const placedSet = new Set(
        cur.markers.filter((m) => m.round === round).map((m) => m.playerId)
      );

      if (cur.settings.turnMode === 'sequential') {
        const currentGuesser = cur.guessQueue[cur.activeGuesserIndex];
        if (!currentGuesser) return;

        if (!activeIds.has(currentGuesser)) {
          const timer = window.setTimeout(() => {
            const latest = matchRef.current;
            const liveSet = new Set(playersRef.current.map((p) => p.id));
            let nextIdx = latest.activeGuesserIndex + 1;
            while (
              nextIdx < latest.guessQueue.length &&
              !liveSet.has(latest.guessQueue[nextIdx])
            ) {
              nextIdx += 1;
            }
            if (nextIdx >= latest.guessQueue.length) {
              commitMatch(
                latest.phase === 'guess1'
                  ? { ...latest, phase: 'cue2' }
                  : finalizeTurn(latest)
              );
            } else {
              commitMatch({ ...latest, activeGuesserIndex: nextIdx });
            }
          }, 600);
          return () => window.clearTimeout(timer);
        }

        if (botIds.has(currentGuesser) && !placedSet.has(currentGuesser)) {
          const timer = window.setTimeout(() => {
            const latest = matchRef.current;
            if (latest.phase !== 'guess1' && latest.phase !== 'guess2') return;
            const expected = latest.guessQueue[latest.activeGuesserIndex];
            if (expected !== currentGuesser) return;
            const occupied = new Set(latest.markers.map((m) => m.cellId));
            const pick = generateBotGuess(
              latest.targetCellId || 'H15',
              latest.phase === 'guess1' ? 1 : 2,
              occupied
            );
            const liveSet = new Set(playersRef.current.map((p) => p.id));
            commitMatch(applyGuess(latest, currentGuesser, pick, liveSet));
          }, 1050);
          return () => window.clearTimeout(timer);
        }
      } else {
        const pendingBot = cur.guessQueue.find(
          (id) => botIds.has(id) && !placedSet.has(id)
        );
        if (pendingBot) {
          const timer = window.setTimeout(() => {
            const latest = matchRef.current;
            if (latest.phase !== 'guess1' && latest.phase !== 'guess2') return;
            const occupied = new Set(latest.markers.map((m) => m.cellId));
            const pick = generateBotGuess(
              latest.targetCellId || 'H15',
              latest.phase === 'guess1' ? 1 : 2,
              occupied
            );
            const liveSet = new Set(playersRef.current.map((p) => p.id));
            commitMatch(applyGuess(latest, pendingBot, pick, liveSet));
          }, 950);
          return () => window.clearTimeout(timer);
        }
      }
    }
  }, [isHost, match, players, commitMatch]);

  return {
    mode,
    roomCode,
    connectionNote,
    match,
    players,
    me,
    isHost,
    isMyTurnToGiveCue,
    isMyTurnToGuess,
    activeGuesserId,
    canSeeSecretTarget,
    updateMyProfile,
    updateSettings,
    addBot,
    removeBot,
    startGame,
    submitCue1,
    submitGuess,
    submitCue2,
    skipCue2,
    nextTurn,
    playAgain,
  };
}

/**
 * Motor multijugador P2P sin servidor usando Trystero (WebRTC + relays públicos Nostr).
 * Gratis, sin límites diarios, sin cuentas y sin backend.
 */
export function useOnlineGameEngine(
  roomCode: string,
  isCreator: boolean,
  initialProfile: PlayerCustomProfile,
  onProfilePersisted: (next: PlayerCustomProfile) => void
): GameEngine {
  const [match, setMatch] = useState<MatchState>(INITIAL_MATCH_STATE);
  const [myId, setMyId] = useState<string>('');
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [remoteProfiles, setRemoteProfiles] = useState<Record<string, UserPresence>>({});
  const [connectionNote, setConnectionNote] = useState<string | null>(
    'Conectando sala…'
  );

  const [localProfile, setLocalProfile] = useState<PlayerCustomProfile>(initialProfile);
  const localProfileRef = useRef(localProfile);
  const [joinedAt] = useState<number>(() => Date.now());

  const roomRef = useRef<Room | null>(null);
  const matchSlotRef = useRef<SharedState<MatchState> | null>(null);
  const profileSlotRef = useRef<UserState<UserPresence | null> | null>(null);

  useEffect(() => {
    localProfileRef.current = localProfile;
  }, [localProfile]);

  useEffect(() => {
    syncRoomCodeToUrl(roomCode);
  }, [roomCode]);

  useEffect(() => {
    let cancelled = false;

    const room = joinRoom(
      {
        appId: APP_ID,
        identity: 'none',
        maxUsers: 10,
        trickleIce: true,
      },
      roomCode
    );
    roomRef.current = room;

    const matchSlot = room.makeState<MatchState>(
      'loyola_match_v1',
      INITIAL_MATCH_STATE as unknown as MatchState & Record<string, never>
    );
    const profileSlot = room.makeUserState<UserPresence>('loyola_profile_v1');

    matchSlotRef.current = matchSlot;
    profileSlotRef.current = profileSlot;

    const refreshPresence = (selfUid: string) => {
      if (cancelled) return;
      const users = Object.keys(room.getUsers());
      const uniqueIds = Array.from(new Set([selfUid, ...users])).filter(Boolean);
      setOnlineUserIds(uniqueIds);

      const allProfiles = profileSlot.getAll();
      const cleaned: Record<string, UserPresence> = {};
      for (const [uid, val] of Object.entries(allProfiles)) {
        if (val) cleaned[uid] = val;
      }
      setRemoteProfiles(cleaned);
    };

    const unsubMatch = matchSlot.onChange((nextVal) => {
      if (!cancelled && nextVal) {
        setMatch(nextVal);
      }
    }, { replay: true });

    const unsubProfile = profileSlot.onChange(() => {
      if (!cancelled && myIdRef.current) {
        refreshPresence(myIdRef.current);
      }
    }, { replay: true });

    const myIdRef = { current: '' };

    const unsubJoin = room.onUserJoin(() => {
      if (!cancelled && myIdRef.current) {
        setConnectionNote(null);
        refreshPresence(myIdRef.current);
      }
    }, { replay: true });

    const unsubLeave = room.onUserLeave(() => {
      if (!cancelled && myIdRef.current) {
        refreshPresence(myIdRef.current);
      }
    });

    const unsubError = room.onError((err) => {
      if (cancelled) return;
      if (err.code === 'relay-failed') {
        setConnectionNote('Red inestable — intentando reconectar…');
      } else if (err.code === 'peer-connect-failed') {
        setConnectionNote(
          'Una conexión directa tardó demasiado (posible red corporativa estricta).'
        );
      }
    });

    room.ready
      .then(() => room.getSelf())
      .then(async (selfInfo) => {
        if (cancelled) return;
        myIdRef.current = selfInfo.userId;
        setMyId(selfInfo.userId);
        setConnectionNote(null);

        const presence: UserPresence = {
          name: localProfileRef.current.name.trim() || 'Jugador',
          color: localProfileRef.current.color,
          avatarEmoji: localProfileRef.current.avatarEmoji,
          joinedAt,
          isCreator,
        };
        await profileSlot.set(presence);
        refreshPresence(selfInfo.userId);
      })
      .catch(() => {
        if (!cancelled) {
          setConnectionNote('No se pudo inicializar la sala P2P.');
        }
      });

    return () => {
      cancelled = true;
      unsubMatch();
      unsubProfile();
      unsubJoin();
      unsubLeave();
      unsubError();
      roomRef.current = null;
      matchSlotRef.current = null;
      profileSlotRef.current = null;
      void room.leave();
    };
  }, [roomCode, isCreator, joinedAt]);

  const commitMatch = useCallback((next: MatchState) => {
    setMatch(next);
    if (matchSlotRef.current) {
      void matchSlotRef.current.set(next);
    }
  }, []);

  const updateMyProfile = useCallback(
    (patch: Partial<PlayerCustomProfile>) => {
      const next: PlayerCustomProfile = {
        ...localProfileRef.current,
        ...patch,
      };
      setLocalProfile(next);
      onProfilePersisted(next);

      if (profileSlotRef.current) {
        const presence: UserPresence = {
          name: next.name.trim() || 'Jugador',
          color: next.color,
          avatarEmoji: next.avatarEmoji,
          joinedAt,
          isCreator,
        };
        void profileSlotRef.current.set(presence);
      }
    },
    [onProfilePersisted, isCreator, joinedAt]
  );

  // Orden determinista: creador primero, luego por hora de llegada y userId.
  // El índice 0 siempre es el Anfitrión (si sale, el siguiente hereda automáticamente).
  const { players, isHost } = useMemo(() => {
    const activeIds =
      onlineUserIds.length > 0 ? onlineUserIds : myId ? [myId] : [];

    const humanEntries = activeIds.map((uid, idx) => {
      const isMe = uid === myId;
      const synced = remoteProfiles[uid];
      const fallbackColor = PIN_COLOR_CHOICES[idx % PIN_COLOR_CHOICES.length].hex;
      const fallbackEmoji = AVATAR_CHOICES[idx % AVATAR_CHOICES.length];

      return {
        id: uid,
        name: isMe
          ? localProfile.name.trim() || synced?.name || 'Jugador'
          : synced?.name?.trim() || `Jugador ${idx + 1}`,
        color: isMe ? localProfile.color : synced?.color || fallbackColor,
        avatarEmoji: isMe
          ? localProfile.avatarEmoji
          : synced?.avatarEmoji || fallbackEmoji,
        joinedAt: isMe
          ? synced?.joinedAt ?? joinedAt
          : synced?.joinedAt ?? Number.MAX_SAFE_INTEGER,
        isCreator: isMe ? isCreator : Boolean(synced?.isCreator),
        isMe,
      };
    });

    humanEntries.sort((a, b) => {
      if (a.isCreator !== b.isCreator) return a.isCreator ? -1 : 1;
      if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
      return a.id.localeCompare(b.id);
    });

    const hostId = humanEntries[0]?.id ?? myId;

    const humanPlayers: UnifiedPlayer[] = humanEntries.map((h) => ({
      id: h.id,
      name: h.name,
      color: h.color,
      avatarEmoji: h.avatarEmoji,
      isBot: false,
      isMe: h.isMe,
      isHost: h.id === hostId,
    }));

    const botPlayers: UnifiedPlayer[] = (match.bots ?? []).map((b) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      avatarEmoji: b.avatarEmoji,
      isBot: true,
      isMe: false,
      isHost: false,
    }));

    return {
      players: [...humanPlayers, ...botPlayers],
      isHost: Boolean(myId) && hostId === myId,
    };
  }, [onlineUserIds, myId, remoteProfiles, localProfile, isCreator, match.bots, joinedAt]);

  return useSharedEngineController({
    mode: 'online',
    roomCode,
    connectionNote,
    match,
    commitMatch,
    players,
    myId,
    isHost,
    updateMyProfile,
  });
}

/**
 * Motor local de práctica contra bots (mismas reglas y perfil personalizado).
 */
export function usePracticeGameEngine(
  initialProfile: PlayerCustomProfile,
  onProfilePersisted: (next: PlayerCustomProfile) => void
): GameEngine {
  const [match, setMatch] = useState<MatchState>(() => ({
    ...INITIAL_MATCH_STATE,
    bots: BOT_ROSTER.slice(0, 3),
    settings: {
      roundsPerPlayer: 1,
      turnMode: 'sequential',
    },
  }));

  const [localProfile, setLocalProfile] = useState<PlayerCustomProfile>(initialProfile);
  const localProfileRef = useRef(localProfile);

  useEffect(() => {
    localProfileRef.current = localProfile;
  }, [localProfile]);

  const updateMyProfile = useCallback(
    (patch: Partial<PlayerCustomProfile>) => {
      const next: PlayerCustomProfile = {
        ...localProfileRef.current,
        ...patch,
      };
      setLocalProfile(next);
      onProfilePersisted(next);
    },
    [onProfilePersisted]
  );

  const myId = 'local-player';

  const players: UnifiedPlayer[] = useMemo(() => {
    const human: UnifiedPlayer = {
      id: myId,
      name: localProfile.name.trim() || 'Tú',
      color: localProfile.color,
      avatarEmoji: localProfile.avatarEmoji,
      isBot: false,
      isMe: true,
      isHost: true,
    };
    const botPlayers: UnifiedPlayer[] = match.bots.map((b) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      avatarEmoji: b.avatarEmoji,
      isBot: true,
      isMe: false,
      isHost: false,
    }));
    return [human, ...botPlayers];
  }, [localProfile, match.bots]);

  return useSharedEngineController({
    mode: 'practice',
    roomCode: 'PRÁCTICA',
    connectionNote: null,
    match,
    commitMatch: setMatch,
    players,
    myId,
    isHost: true,
    updateMyProfile,
  });
}
