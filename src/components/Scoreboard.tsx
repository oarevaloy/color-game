import React from 'react';
import { Check, Crown, SkipForward, UserX } from 'lucide-react';
import type { GameEngine } from '../game/useGameEngine';

interface ScoreboardProps {
  engine: GameEngine;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({ engine }) => {
  const {
    mode,
    match,
    players,
    isHost,
    activeGuesserId,
    skipPlayerTurn,
    removePlayer,
  } = engine;

  const sortedPlayers = [...players].sort((a, b) => {
    const scoreDiff = (match.scores[b.id] || 0) - (match.scores[a.id] || 0);
    if (scoreDiff !== 0) return scoreDiff;
    return a.name.localeCompare(b.name);
  });

  const currentRound: 1 | 2 | null =
    match.phase === 'guess1' ? 1 : match.phase === 'guess2' ? 2 : null;

  return (
    <div className="scoreboard-card">
      <div className="scoreboard-header">
        <h3 className="scoreboard-title">Jugadores y puntos</h3>
        <span className="tiny-tag">
          {players.length} en sala
        </span>
      </div>

      <div className="scoreboard-list">
        {sortedPlayers.map((player) => {
          const isCueGiver = match.cueGiverId === player.id;
          const isActiveTurn =
            (isCueGiver && (match.phase === 'cue1' || match.phase === 'cue2')) ||
            activeGuesserId === player.id;

          const hasPlacedThisRound =
            currentRound !== null &&
            match.markers.some(
              (m) => m.playerId === player.id && m.round === currentRound
            );

          const isWaitingSimultaneous =
            currentRound !== null &&
            match.settings.turnMode === 'simultaneous' &&
            match.guessQueue.includes(player.id) &&
            !hasPlacedThisRound;

          const isAbsent = !player.isBot && !player.isOnline;
          const canHostManage = isHost && mode === 'online' && !player.isBot && !player.isMe;
          const canHostSkip = canHostManage && isAbsent && (isActiveTurn || isWaitingSimultaneous);

          const score = match.scores[player.id] || 0;

          return (
            <div
              key={player.id}
              className={`score-row ${isActiveTurn ? 'active-turn' : ''} ${
                player.isMe ? 'is-me' : ''
              } ${isAbsent ? 'is-offline' : ''}`}
            >
              <div className="player-identity">
                <div
                  className="player-avatar"
                  style={{ backgroundColor: player.color }}
                >
                  {player.photo ? (
                    <img src={player.photo} alt={player.name} />
                  ) : player.avatarEmoji ? (
                    <span>{player.avatarEmoji}</span>
                  ) : (
                    player.name.slice(0, 2).toUpperCase()
                  )}
                </div>

                <div className="player-name-wrap">
                  <span className="player-name">{player.name}</span>
                  {player.isMe && <span className="tiny-tag you">Tú</span>}
                  {isCueGiver && <span className="tiny-tag giver">Pistas</span>}
                  {player.isBot && <span className="tiny-tag">Bot</span>}
                  {isAbsent && <span className="tiny-tag offline">Ausente</span>}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {canHostSkip && (
                  <button
                    type="button"
                    className="host-mini-btn"
                    title={`Saltar turno de ${player.name}`}
                    aria-label={`Saltar turno de ${player.name}`}
                    onClick={() => skipPlayerTurn(player.id)}
                  >
                    <SkipForward size={12} />
                    <span>Saltar</span>
                  </button>
                )}
                {canHostManage && isAbsent && (
                  <button
                    type="button"
                    className="host-mini-btn danger"
                    title={`Quitar a ${player.name} de la sala`}
                    aria-label={`Quitar a ${player.name} de la sala`}
                    onClick={() => removePlayer(player.id)}
                  >
                    <UserX size={12} />
                  </button>
                )}
                {hasPlacedThisRound && (
                  <span
                    title="Ficha colocada"
                    style={{
                      color: 'var(--accent-teal)',
                      display: 'inline-flex',
                    }}
                  >
                    <Check size={14} />
                  </span>
                )}
                {isActiveTurn && (
                  <span
                    title="Turno activo"
                    style={{
                      color: 'var(--accent-warm)',
                      display: 'inline-flex',
                    }}
                  >
                    <Crown size={13} />
                  </span>
                )}
                <span className="score-val">{score}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
