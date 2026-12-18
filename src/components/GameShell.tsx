import React, { useCallback, useState } from 'react';
import {
  Check,
  Copy,
  HelpCircle,
  LogOut,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { buildInviteUrl } from '../game/profile';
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
    connectionNote,
    match,
    players,
    me,
    isMyTurnToGiveCue,
    isMyTurnToGuess,
    activeGuesserId,
    submitGuess,
    leaveRoom,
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
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [showPlayersDrawer, setShowPlayersDrawer] = useState(false);
  const [muted, setMuted] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFx.enabled = !next;
  };

  const handleRequestLeave = () => {
    if (mode === 'practice') {
      void leaveRoom();
      return;
    }
    setShowLeaveConfirm(true);
  };

  const handleConfirmLeave = async () => {
    setLeaving(true);
    try {
      await leaveRoom();
    } finally {
      setLeaving(false);
      setShowLeaveConfirm(false);
    }
  };

  const handleCopyRoomLink = async () => {
    try {
      const url = roomCode ? buildInviteUrl(roomCode) : window.location.href;
      await navigator.clipboard.writeText(url);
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
          <img
            src="/logo.webp"
            alt="Loyolas"
            className="header-logo"
          />
          <h1 className="sr-only">Loyolas</h1>

          {roomCode && (
            <button
              type="button"
              className="room-pill"
              title={
                mode === 'online'
                  ? 'Copiar enlace de invitación'
                  : 'Modo práctica local'
              }
              onClick={mode === 'online' ? handleCopyRoomLink : undefined}
            >
              <span className="room-label">
                {mode === 'online' ? 'Sala' : 'Modo'}
              </span>
              <span className="mono">{roomCode}</span>
              {mode === 'online' &&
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

          <button
            id="leave-room-btn"
            type="button"
            className="icon-btn"
            aria-label="Salir de la sala"
            title="Salir de la sala"
            onClick={handleRequestLeave}
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {match.phase === 'setup' ? (
        <LobbySetup engine={engine} />
      ) : (
        <main className="play-workspace">
          <div className="board-column">
            {mode === 'online' && connectionNote && (
              <div className="connection-banner" role="status">
                <WifiOff size={15} />
                <span>{connectionNote} Tu lugar y tus puntos siguen guardados.</span>
              </div>
            )}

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

      {showLeaveConfirm && (
        <div
          className="modal-backdrop"
          onClick={() => !leaving && setShowLeaveConfirm(false)}
        >
          <div
            className="modal-sheet"
            style={{ maxWidth: 400 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>¿Salir de la sala {roomCode}?</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Cancelar"
                onClick={() => !leaving && setShowLeaveConfirm(false)}
              >
                <X size={17} />
              </button>
            </div>
            <p className="studio-card-sub" style={{ marginBottom: 18 }}>
              Si solo vas a cambiar de pestaña o bloquear tu celular, no hace falta salir: tu lugar y tus puntos se mantienen guardados automáticamente.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={leaving}
                onClick={() => setShowLeaveConfirm(false)}
              >
                Seguir en la sala
              </button>
              <button
                id="confirm-leave-btn"
                type="button"
                className="btn btn-primary"
                disabled={leaving}
                onClick={handleConfirmLeave}
              >
                <LogOut size={15} />
                {leaving ? 'Saliendo…' : 'Sí, salir'}
              </button>
            </div>
          </div>
        </div>
      )}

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
