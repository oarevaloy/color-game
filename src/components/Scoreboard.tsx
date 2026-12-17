import React from 'react';
import { Check, Crown } from 'lucide-react';
import type { GameEngine } from '../game/useGameEngine';

interface ScoreboardProps {
  engine: GameEngine;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({ engine }) => {
  const { match, players, activeGuesserId } = engine;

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

          const score = match.scores[player.id] || 0;

          return (
            <div
              key={player.id}
              className={`score-row ${isActiveTurn ? 'active-turn' : ''} ${
                player.isMe ? 'is-me' : ''
              }`}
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
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
