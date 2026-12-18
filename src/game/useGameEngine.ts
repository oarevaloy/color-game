import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  goOnline,
  onDisconnect,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import {
  db,
  hydrateMatchState,
  sanitizeForFirebase,
} from './firebase';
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
  skipActivePlayerTurn,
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
  removePlayer: (playerId: string) => void;
  skipPlayerTurn: (playerId: string) => void;
  leaveRoom: () => Promise<void>;
  startGame: () => void;
  submitCue1: (targetCellId: string, cue1: string) => void;
  submitGuess: (cellId: string) => void;
  submitCue2: (cue2: string) => void;
  skipCue2: () => void;
  nextTurn: () => void;
  playAgain: () => void;
}

interface PlayerPresenceRecord extends PlayerCustomProfile {
  joinedAt: number;
  isCreator: boolean;
  online?: boolean;
  lastSeen?: number;
}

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
  onRemoveHumanPlayer?: (playerId: string) => void;
  onLeaveRoom: () => Promise<void>;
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
    onRemoveHumanPlayer,
    onLeaveRoom,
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

  const skipPlayerTurn = useCallback(
    (playerId: string) => {
      if (!isHost) return;
      const cur = matchRef.current;
      const activeIds = playersRef.current.map((p) => p.id);
      const next = skipActivePlayerTurn(cur, playerId, activeIds);
      if (next !== cur) {
        commitMatch(next);
      }
    },
    [isHost, commitMatch]
  );

  const removePlayer = useCallback(
    (playerId: string) => {
      if (!isHost || playerId === myId) return;
      onRemoveHumanPlayer?.(playerId);
      const cur = matchRef.current;
      if (cur.phase !== 'setup' && cur.phase !== 'reveal' && cur.phase !== 'gameover') {
        const remainingIds = playersRef.current
          .filter((p) => p.id !== playerId)
          .map((p) => p.id);
        const next = skipActivePlayerTurn(cur, playerId, remainingIds);
        if (next !== cur) {
          commitMatch(next);
        }
      }
    },
    [isHost, myId, onRemoveHumanPlayer, commitMatch]
  );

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
    removePlayer,
    skipPlayerTurn,
    leaveRoom: onLeaveRoom,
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
 * Motor multijugador en tiempo real respaldado por Firebase Realtime Database.
 * Usa presencia suave (online: false al pausar pestaña) y reconexión rápida al volver al foco
 * para no sacar a los jugadores si cambian de pestaña o bloquean el celular.
 */
export function useOnlineGameEngine(
  roomCode: string,
  myId: string,
  isCreator: boolean,
  initialJoinedAt: number,
  initialProfile: PlayerCustomProfile,
  onProfilePersisted: (next: PlayerCustomProfile) => void,
  onLeaveSession: () => void
): GameEngine {
  const [joinedAt] = useState<number>(() => initialJoinedAt);
  const [match, setMatch] = useState<MatchState>(INITIAL_MATCH_STATE);
  const [remotePlayers, setRemotePlayers] = useState<
    Record<string, PlayerPresenceRecord>
  >({});
  const [isLocallyConnected, setIsLocallyConnected] = useState(true);
  const [connectionNote, setConnectionNote] = useState<string | null>(
    'Conectando con la sala…'
  );

  const [localProfile, setLocalProfile] =
    useState<PlayerCustomProfile>(initialProfile);
  const localProfileRef = useRef(localProfile);
  const leavingRef = useRef(false);

  useEffect(() => {
    localProfileRef.current = localProfile;
  }, [localProfile]);

  useEffect(() => {
    syncRoomCodeToUrl(roomCode);
  }, [roomCode]);

  useEffect(() => {
    if (!db) return;
    const dbInstance = db;
    leavingRef.current = false;

    const matchPathRef = ref(dbInstance, `rooms/${roomCode}/match`);
    const playersPathRef = ref(dbInstance, `rooms/${roomCode}/players`);
    const myPlayerRef = ref(dbInstance, `rooms/${roomCode}/players/${myId}`);
    const connectedRef = ref(dbInstance, '.info/connected');

    const handleDbError = (err: Error) => {
      const msg = err.message || '';
      if (/permission/i.test(msg)) {
        setConnectionNote(
          'Firebase rechazó el acceso: revisa las reglas de Realtime Database para /rooms.'
        );
      } else {
        setConnectionNote('Conexión inestable — reintentando automáticamente…');
      }
    };

    const writeOnlinePresence = () => {
      if (leavingRef.current) return;
      const presence: PlayerPresenceRecord = {
        name: localProfileRef.current.name.trim() || 'Jugador',
        color: localProfileRef.current.color,
        avatarEmoji: localProfileRef.current.avatarEmoji,
        joinedAt,
        isCreator,
        online: true,
        lastSeen: Date.now(),
      };

      // Presencia suave: escribe el registro completo primero y al desconectar marca online: false
      // en lugar de eliminar al jugador, preservando su asiento, puntos y turno si cambia de pestaña.
      set(myPlayerRef, presence)
        .then(() =>
          onDisconnect(myPlayerRef).update({
            online: false,
            lastSeen: serverTimestamp(),
          })
        )
        .then(() => {
          if (!leavingRef.current) {
            setIsLocallyConnected(true);
            setConnectionNote(null);
          }
        })
        .catch(handleDbError);
    };

    const unsubConnected = onValue(connectedRef, (snap) => {
      const isConnected = Boolean(snap.val());
      if (!isConnected) {
        setIsLocallyConnected(false);
        setConnectionNote('Reconectando con la sala…');
        return;
      }
      writeOnlinePresence();
    });

    const unsubMatch = onValue(
      matchPathRef,
      (snap) => {
        const val = snap.val();
        if (val !== null && val !== undefined) {
          setMatch(hydrateMatchState(val));
        }
      },
      handleDbError
    );

    const unsubPlayers = onValue(
      playersPathRef,
      (snap) => {
        const val = snap.val() as Record<string, PlayerPresenceRecord> | null;
        setRemotePlayers(val ?? {});
      },
      handleDbError
    );

    // Reconexión inmediata al volver a la pestaña o desbloquear la pantalla en móvil
    const handleResumeConnection = () => {
      if (leavingRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      goOnline(dbInstance);
      writeOnlinePresence();
    };

    document.addEventListener('visibilitychange', handleResumeConnection);
    window.addEventListener('pageshow', handleResumeConnection);
    window.addEventListener('online', handleResumeConnection);

    return () => {
      document.removeEventListener('visibilitychange', handleResumeConnection);
      window.removeEventListener('pageshow', handleResumeConnection);
      window.removeEventListener('online', handleResumeConnection);
      unsubConnected();
      unsubMatch();
      unsubPlayers();
    };
  }, [roomCode, myId, joinedAt, isCreator]);

  const commitMatch = useCallback(
    (next: MatchState) => {
      setMatch(next);
      if (!db) return;
      const matchPathRef = ref(db, `rooms/${roomCode}/match`);
      void set(matchPathRef, sanitizeForFirebase(next)).catch((err: Error) => {
        if (/permission/i.test(err.message || '')) {
          setConnectionNote(
            'Firebase rechazó la escritura: revisa las reglas de Realtime Database para /rooms.'
          );
        }
      });
    },
    [roomCode]
  );

  const updateMyProfile = useCallback(
    (patch: Partial<PlayerCustomProfile>) => {
      const next: PlayerCustomProfile = {
        ...localProfileRef.current,
        ...patch,
      };
      setLocalProfile(next);
      onProfilePersisted(next);

      if (!db) return;
      const myPlayerRef = ref(db, `rooms/${roomCode}/players/${myId}`);
      void update(myPlayerRef, {
        name: next.name.trim() || 'Jugador',
        color: next.color,
        avatarEmoji: next.avatarEmoji,
        joinedAt,
        isCreator,
        online: true,
        lastSeen: serverTimestamp(),
      }).catch(() => {});
    },
    [roomCode, myId, joinedAt, isCreator, onProfilePersisted]
  );

  const handleRemoveHumanPlayer = useCallback(
    (playerId: string) => {
      if (!db || playerId === myId) return;
      const targetRef = ref(db, `rooms/${roomCode}/players/${playerId}`);
      void remove(targetRef).catch(() => {});
    },
    [roomCode, myId]
  );

  const handleLeaveRoom = useCallback(async () => {
    leavingRef.current = true;
    if (db) {
      const myPlayerRef = ref(db, `rooms/${roomCode}/players/${myId}`);
      try {
        await onDisconnect(myPlayerRef).cancel();
      } catch {
        // ignorar
      }
      try {
        await remove(myPlayerRef);
      } catch {
        // ignorar
      }
    }
    onLeaveSession();
  }, [roomCode, myId, onLeaveSession]);

  // Orden determinista: creador primero, luego por hora de llegada y userId.
  // El índice 0 siempre es el Anfitrión (si sale, el siguiente hereda automáticamente).
  const { players, isHost } = useMemo(() => {
    const activeIds = Array.from(
      new Set([myId, ...Object.keys(remotePlayers)])
    );

    const humanEntries = activeIds.map((uid, idx) => {
      const isMe = uid === myId;
      const synced = remotePlayers[uid];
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
        isOnline: isMe ? isLocallyConnected : synced?.online !== false,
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
      isOnline: h.isOnline,
    }));

    const botPlayers: UnifiedPlayer[] = (match.bots ?? []).map((b) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      avatarEmoji: b.avatarEmoji,
      isBot: true,
      isMe: false,
      isHost: false,
      isOnline: true,
    }));

    return {
      players: [...humanPlayers, ...botPlayers],
      isHost: hostId === myId,
    };
  }, [
    remotePlayers,
    myId,
    localProfile,
    isCreator,
    match.bots,
    joinedAt,
    isLocallyConnected,
  ]);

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
    onRemoveHumanPlayer: handleRemoveHumanPlayer,
    onLeaveRoom: handleLeaveRoom,
  });
}

/**
 * Motor local de práctica contra bots (mismas reglas y perfil personalizado).
 */
export function usePracticeGameEngine(
  initialProfile: PlayerCustomProfile,
  onProfilePersisted: (next: PlayerCustomProfile) => void,
  onLeaveSession: () => void
): GameEngine {
  const [match, setMatch] = useState<MatchState>(() => ({
    ...INITIAL_MATCH_STATE,
    bots: BOT_ROSTER.slice(0, 3),
    settings: {
      roundsPerPlayer: 1,
      turnMode: 'sequential',
    },
  }));

  const [localProfile, setLocalProfile] =
    useState<PlayerCustomProfile>(initialProfile);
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

  const handleLeaveRoom = useCallback(async () => {
    onLeaveSession();
  }, [onLeaveSession]);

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
      isOnline: true,
    };
    const botPlayers: UnifiedPlayer[] = match.bots.map((b) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      avatarEmoji: b.avatarEmoji,
      isBot: true,
      isMe: false,
      isHost: false,
      isOnline: true,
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
    onLeaveRoom: handleLeaveRoom,
  });
}
