import React from 'react';
import { Award, RotateCcw, Trophy } from 'lucide-react';
import type { GameEngine } from '../game/useGameEngine';

interface GameOverModalProps {
  engine: GameEngine;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({ engine }) => {
  const { match, players, isHost, playAgain } = engine;

  const ranked = [...players].sort((a, b) => {
    const diff = (match.scores[b.id] || 0) - (match.scores[a.id] || 0);
    if (diff !== 0) return diff;
    return (match.exactHitCounts[b.id] || 0) - (match.exactHitCounts[a.id] || 0);
  });

  const winner = ranked[0];

  const topExact = [...players].sort(
    (a, b) => (match.exactHitCounts[b.id] || 0) - (match.exactHitCounts[a.id] || 0)
  )[0];
  const topExactVal = topExact ? match.exactHitCounts[topExact.id] || 0 : 0;

  const topCueGiver = [...players].sort(
    (a, b) => (match.cueGiverPoints[b.id] || 0) - (match.cueGiverPoints[a.id] || 0)
  )[0];
  const topCueVal = topCueGiver ? match.cueGiverPoints[topCueGiver.id] || 0 : 0;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Resultados finales">
      <div className="modal-card">
        <div className="modal-header" style={{ marginBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trophy size={24} color="#C98A1C" />
            <h2>{winner ? `¡${winner.name} gana!` : 'Partida completada'}</h2>
          </div>
        </div>
        <p className="turn-desc">
          Se completaron {match.totalTurns} turnos en el espectro de 480 colores.
        </p>

        <div className="podium-list">
          {ranked.map((player, index) => (
            <div
              key={player.id}
              className={`podium-row ${index === 0 ? 'winner' : ''}`}
            >
              <div className="player-identity">
                <span
                  className="mono"
                  style={{
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    width: 22,
                    color: index === 0 ? '#B45309' : 'var(--ink-muted)',
                  }}
                >
                  #{index + 1}
                </span>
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
                </div>
              </div>
              <span className="score-val">
                {match.scores[player.id] || 0}{' '}
                {(match.scores[player.id] || 0) === 1 ? 'pt' : 'pts'}
              </span>
            </div>
          ))}
        </div>

        {(topExactVal > 0 || topCueVal > 0) && (
          <div className="awards-strip">
            <div className="award-mini-card">
              <div className="award-mini-label">
                <Award size={12} style={{ display: 'inline', marginRight: 4 }} />
                Ojo de precisión
              </div>
              <div className="award-mini-val">
                {topExactVal > 0
                  ? `${topExact.name} (${topExactVal} ${topExactVal === 1 ? 'exacto' : 'exactos'})`
                  : 'Sin aciertos exactos'}
              </div>
            </div>
            <div className="award-mini-card">
              <div className="award-mini-label">
                <Award size={12} style={{ display: 'inline', marginRight: 4 }} />
                Maestro de pistas
              </div>
              <div className="award-mini-val">
                {topCueVal > 0 ? `${topCueGiver.name} (+${topCueVal} pts)` : '—'}
              </div>
            </div>
          </div>
        )}

        {isHost ? (
          <button
            id="play-again-btn"
            type="button"
            className="btn btn-primary btn-full"
            onClick={playAgain}
          >
            <RotateCcw size={16} />
            Jugar de nuevo
          </button>
        ) : (
          <p className="turn-desc" style={{ textAlign: 'center' }}>
            Esperando a que el anfitrión inicie una revancha…
          </p>
        )}
      </div>
    </div>
  );
};
