import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRoomCode,
  myPlayer,
  useIsHost,
  useMultiplayerState,
  usePlayersList,
} from 'playroomkit';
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
  mode: 'playroom' | 'practice';
  roomCode: string | null;
  match: MatchState;
  players: UnifiedPlayer[];
  me: UnifiedPlayer | null;
  isHost: boolean;
  isMyTurnToGiveCue: boolean;
  isMyTurnToGuess: boolean;
  activeGuesserId: string | null;
  canSeeSecretTarget: boolean;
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

function useSharedEngineController(params: {
  mode: 'playroom' | 'practice';
  roomCode: string | null;
  match: MatchState;
  commitMatch: (next: MatchState) => void;
  players: UnifiedPlayer[];
  myId: string;
  isHost: boolean;
}): GameEngine {
  const { mode, roomCode, match, commitMatch, players, myId, isHost } = params;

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

  // Audio feedback when phase changes or it becomes your turn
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

  // Host-only: automate bot actions & handle disconnected players cleanly
  useEffect(() => {
    if (!isHost) return;
    const cur = match;
    if (cur.phase === 'setup' || cur.phase === 'reveal' || cur.phase === 'gameover') {
      return;
    }

    const activeIds = new Set(players.map((p) => p.id));
    const botIds = new Set(cur.bots.map((b) => b.id));

    // Guard: if the Cue Giver disconnected during cue1 or cue2, skip cleanly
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

    // Bot as Cue Giver (Cue 1)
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

    // Bot as Cue Giver (Cue 2)
    if (cur.phase === 'cue2' && botIds.has(cur.cueGiverId)) {
      const timer = window.setTimeout(() => {
        const latest = matchRef.current;
        if (latest.phase !== 'cue2' || !botIds.has(latest.cueGiverId)) return;
        const { cue2 } = generateBotClues(latest.targetCellId || 'H15');
        commitMatch(applyCue2(latest, cue2));
      }, 1250);
      return () => window.clearTimeout(timer);
    }

    // Guessing phases: bot turn OR disconnected guesser auto-skip
    if (cur.phase === 'guess1' || cur.phase === 'guess2') {
      const round: 1 | 2 = cur.phase === 'guess1' ? 1 : 2;
      const placedSet = new Set(
        cur.markers.filter((m) => m.round === round).map((m) => m.playerId)
      );

      if (cur.settings.turnMode === 'sequential') {
        const currentGuesser = cur.guessQueue[cur.activeGuesserIndex];
        if (!currentGuesser) return;

        // Disconnected guesser? Skip immediately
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

        // Bot's sequential turn to guess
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
        // Simultaneous mode: let any unplaced bot drop its marker staggered nicely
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
    match,
    players,
    me,
    isHost,
    isMyTurnToGiveCue,
    isMyTurnToGuess,
    activeGuesserId,
    canSeeSecretTarget,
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
 * PlayroomKit-backed multiplayer engine.
 * Must only be mounted AFTER `insertCoin()` resolves.
 */
export function usePlayroomGameEngine(): GameEngine {
  const [rawMatch, setRawMatch] = useMultiplayerState<MatchState>(
    'chromacue_match_v1',
    INITIAL_MATCH_STATE
  );
  const playroomPlayers = usePlayersList(true);
  const host = useIsHost();

  const match: MatchState = rawMatch ?? INITIAL_MATCH_STATE;
  const self = myPlayer();
  const myId = self?.id ?? '';

  const commitMatch = useCallback(
    (next: MatchState) => {
      setRawMatch(next, true);
    },
    [setRawMatch]
  );

  const players: UnifiedPlayer[] = useMemo(() => {
    const humanPlayers: UnifiedPlayer[] = playroomPlayers.map((p, idx) => {
      const profile = p.getProfile();
      return {
        id: p.id,
        name: profile?.name || `Jugador ${idx + 1}`,
        color: profile?.color?.hexString || '#2563EB',
        photo: profile?.photo,
        isBot: false,
        isMe: p.id === myId,
        isHost: idx === 0,
      };
    });

    const botPlayers: UnifiedPlayer[] = (match.bots ?? []).map((b) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      avatarEmoji: b.avatarEmoji,
      isBot: true,
      isMe: false,
      isHost: false,
    }));

    return [...humanPlayers, ...botPlayers];
  }, [playroomPlayers, myId, match.bots]);

  const roomCode = getRoomCode() ?? null;

  return useSharedEngineController({
    mode: 'playroom',
    roomCode,
    match,
    commitMatch,
    players,
    myId,
    isHost: host,
  });
}

/**
 * Local single-device practice engine (same rules, instant 3 AI bots).
 */
export function usePracticeGameEngine(playerName: string): GameEngine {
  const [match, setMatch] = useState<MatchState>(() => ({
    ...INITIAL_MATCH_STATE,
    bots: BOT_ROSTER.slice(0, 3),
    settings: {
      roundsPerPlayer: 1,
      turnMode: 'sequential',
    },
  }));

  const myId = 'local-player';

  const players: UnifiedPlayer[] = useMemo(() => {
    const human: UnifiedPlayer = {
      id: myId,
      name: playerName.trim() || 'Tú',
      color: '#1D4ED8',
      avatarEmoji: '🎨',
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
  }, [playerName, match.bots]);

  return useSharedEngineController({
    mode: 'practice',
    roomCode: 'PRÁCTICA',
    match,
    commitMatch: setMatch,
    players,
    myId,
    isHost: true,
  });
}
