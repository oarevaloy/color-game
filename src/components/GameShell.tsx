import React, { useCallback, useState } from 'react';
import {
  Check,
  Copy,
  HelpCircle,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundFx } from '../game/sound';
import type { GameEngine } from '../game/useGameEngine';
import { ColorBoard } from './ColorBoard';
import { GameOverModal } from './GameOverModal';
import { LobbySetup } from './LobbySetup';
import { RulesModal } from './RulesModal';
import { Scoreboard } from './Scoreboard';
import { TurnPanel } from './TurnPanel';

interface GameShellProps {
  engine: GameEngine;
}

export const GameShell: React.FC<GameShellProps> = ({ engine }) => {
  const {
    mode,
    roomCode,
    match,
    players,
    me,
    isMyTurnToGiveCue,
    isMyTurnToGuess,
    activeGuesserId,
    submitGuess,
  } = engine;

  const phaseKey = `${match.phase}-${match.turnIndex}`;
  const [selectionState, setSelectionState] = useState<{
    key: string;
    cellId: string | null;
  }>({ key: '', cellId: null });

  const selectedCellId =
    selectionState.key === phaseKey
      ? selectionState.cellId
      : match.phase === 'cue1' && isMyTurnToGiveCue
      ? match.cardChoices[0] ?? null
      : null;

  const setSelectedCellId = useCallback(
    (cellId: string | null) => {
      setSelectionState({ key: phaseKey, cellId });
    },
    [phaseKey]
  );

  const [showRules, setShowRules] = useState(false);
  const [showPlayersDrawer, setShowPlayersDrawer] = useState(false);
  const [muted, setMuted] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFx.enabled = !next;
  };

  const handleCopyRoomLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // ignorar
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleQuickConfirmCell = useCallback(
    (cellId: string) => {
      submitGuess(cellId);
      setSelectedCellId(null);
    },
    [submitGuess, setSelectedCellId]
  );

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const cueGiver = playerMap.get(match.cueGiverId);
  const activeGuesser = activeGuesserId ? playerMap.get(activeGuesserId) : null;

  const mobileBannerStatus = (() => {
    if (match.phase === 'cue1') {
      return isMyTurnToGiveCue
        ? 'Tu turno · Da una pista de 1 palabra'
        : `${cueGiver?.name ?? 'El jugador'} está eligiendo un tono…`;
    }
    if (match.phase === 'guess1' || match.phase === 'guess2') {
      const r = match.phase === 'guess1' ? 1 : 2;
      if (isMyTurnToGuess) return `Tu turno · Toca el tablero (Ronda ${r})`;
      if (activeGuesser) return `Turno de ${activeGuesser.name} (Ronda ${r})`;
      return `Adivinando · Ronda ${r}`;
    }
    if (match.phase === 'cue2') {
      return isMyTurnToGiveCue
        ? 'Tu turno · Da la 2.ª pista'
        : `${cueGiver?.name ?? 'El jugador'} escribiendo Pista 2…`;
    }
    if (match.phase === 'reveal') return '¡Color revelado!';
    return 'Partida terminada';
  })();

  const myScore = me ? match.scores[me.id] || 0 : 0;

  return (
    <div className="game-shell">
      <header className="game-header">
        <div className="header-left">
          <div className="brand-mark" style={{ width: 28, height: 28 }} aria-hidden="true">
            <span style={{ background: '#E07A5F' }} />
            <span style={{ background: '#F2CC8F' }} />
            <span style={{ background: '#3D998B' }} />
            <span style={{ background: '#4F6D9A' }} />
          </div>
          <h1 className="header-title">ChromaCue</h1>

          {roomCode && (
            <button
              type="button"
              className="room-pill"
              title={
                mode === 'playroom'
                  ? 'Copiar enlace de invitación'
                  : 'Modo práctica local'
              }
              onClick={mode === 'playroom' ? handleCopyRoomLink : undefined}
            >
              <span className="room-label">
                {mode === 'playroom' ? 'Sala' : 'Modo'}
              </span>
              <span className="mono">{roomCode}</span>
              {mode === 'playroom' &&
                (copiedCode ? <Check size={13} /> : <Copy size={13} />)}
            </button>
          )}
        </div>

        {match.phase !== 'setup' && (
          <div className="header-center">
            <span className="turn-badge">
              Turno {Math.min(match.turnIndex + 1, match.totalTurns)} / {match.totalTurns}
              {cueGiver ? ` · Da pistas: ${cueGiver.name}` : ''}
            </span>
          </div>
        )}

        <div className="header-right">
          {match.phase !== 'setup' && (
            <button
              id="mobile-players-btn"
              type="button"
              className="mobile-players-btn"
              onClick={() => setShowPlayersDrawer(true)}
            >
              <Users size={14} />
              <span className="mono">
                {myScore} {myScore === 1 ? 'pt' : 'pts'}
              </span>
            </button>
          )}

          <button
            id="mute-btn"
            type="button"
            className="icon-btn"
            aria-label={muted ? 'Activar sonidos' : 'Silenciar sonidos'}
            title={muted ? 'Activar sonidos' : 'Silenciar sonidos'}
            onClick={handleToggleMute}
          >
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>

          <button
            id="rules-btn"
            type="button"
            className="icon-btn"
            aria-label="Cómo jugar"
            title="Cómo jugar"
            onClick={() => setShowRules(true)}
          >
            <HelpCircle size={17} />
          </button>
        </div>
      </header>

      {match.phase === 'setup' ? (
        <LobbySetup engine={engine} />
      ) : (
        <main className="play-workspace">
          <div className="board-column">
            {/* Banner móvil compacto sobre el tablero */}
            <div className="mobile-cue-banner">
              <div className="mobile-cue-text">
                <div className="mobile-cue-status">{mobileBannerStatus}</div>
                <div className="mobile-cue-words">
                  {match.cue1 ? (
                    <>
                      «{match.cue1}»
                      {match.cue2 ? ` · «${match.cue2}»` : ''}
                    </>
                  ) : (
                    `Turno ${match.turnIndex + 1} de ${match.totalTurns}`
                  )}
                </div>
              </div>
              <span className="tiny-tag">
                {match.turnIndex + 1}/{match.totalTurns}
              </span>
            </div>

            <ColorBoard
              engine={engine}
              selectedCellId={selectedCellId}
              onSelectCell={setSelectedCellId}
              onQuickConfirmCell={handleQuickConfirmCell}
            />
          </div>

          <aside className="side-rail">
            <TurnPanel
              key={phaseKey}
              engine={engine}
              selectedCellId={selectedCellId}
              onSelectCell={setSelectedCellId}
            />
            <div className="desktop-scoreboard-slot">
              <Scoreboard engine={engine} />
            </div>
          </aside>
        </main>
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {match.phase === 'gameover' && <GameOverModal engine={engine} />}

      {showPlayersDrawer && (
        <div
          className="modal-backdrop"
          style={{ alignItems: 'flex-end', padding: 0 }}
          onClick={() => setShowPlayersDrawer(false)}
        >
          <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ marginBottom: 10 }}>
              <h2 style={{ fontSize: '1.05rem' }}>
                Turno {Math.min(match.turnIndex + 1, match.totalTurns)} / {match.totalTurns}
              </h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Cerrar marcador de jugadores"
                onClick={() => setShowPlayersDrawer(false)}
              >
                <X size={17} />
              </button>
            </div>
            <Scoreboard engine={engine} />
          </div>
        </div>
      )}
    </div>
  );
};
