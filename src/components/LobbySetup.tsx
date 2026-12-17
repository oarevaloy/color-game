import React, { useState } from 'react';
import { Bot, Check, Copy, Play, Trash2, Users } from 'lucide-react';
import { BOT_ROSTER } from '../game/rules';
import type { GameEngine } from '../game/useGameEngine';

interface LobbySetupProps {
  engine: GameEngine;
}

export const LobbySetup: React.FC<LobbySetupProps> = ({ engine }) => {
  const {
    mode,
    roomCode,
    match,
    players,
    isHost,
    updateSettings,
    addBot,
    removeBot,
    startGame,
  } = engine;

  const [copied, setCopied] = useState(false);

  const canAddMoreBots = match.bots.length < BOT_ROSTER.length && players.length < 10;
  const canStart = players.length >= 2;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const totalTurns = players.length * match.settings.roundsPerPlayer;

  return (
    <main className="setup-container">
      <div className="setup-grid">
        {/* Izquierda: Jugadores e invitación */}
        <section className="studio-card">
          <h2>{mode === 'playroom' ? 'Sala multijugador' : 'Mesa de práctica'}</h2>
          <p className="studio-card-sub">
            {mode === 'playroom'
              ? 'Comparte el enlace de tu sala para que tus amigos se unan desde su celular o computadora; Playroom sincroniza todo automáticamente.'
              : 'Juega al instante contra bots inteligentes de color o invita amigos cuando quieras en el modo en línea.'}
          </p>

          {mode === 'playroom' && roomCode && (
            <div className="invite-box">
              <div>
                <div className="invite-code-label">Código de sala</div>
                <div className="invite-code-value mono">{roomCode}</div>
              </div>
              <button
                id="copy-invite-btn"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCopyInvite}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? '¡Enlace copiado!' : 'Copiar enlace'}
              </button>
            </div>
          )}

          <div className="setup-players-list">
            {players.map((player) => (
              <div key={player.id} className="setup-player-row">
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
                    {player.isHost && <span className="tiny-tag host">Anfitrión</span>}
                    {player.isBot && <span className="tiny-tag">Bot IA</span>}
                  </div>
                </div>

                {isHost && player.isBot && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-label={`Quitar a ${player.name}`}
                    onClick={() => removeBot(player.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {isHost && (
            <button
              id="add-bot-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!canAddMoreBots}
              onClick={addBot}
            >
              <Bot size={15} />
              Agregar Bot IA ({match.bots.length}/{BOT_ROSTER.length})
            </button>
          )}
        </section>

        {/* Derecha: Ajustes de la partida */}
        <section className="studio-card">
          <h2>Ajustes de partida</h2>
          <p className="studio-card-sub">
            {isHost
              ? 'Personaliza la duración y el ritmo de los turnos antes de comenzar.'
              : 'Esperando a que el anfitrión configure e inicie la partida.'}
          </p>

          <div className="setting-group">
            <label className="setting-label">Turnos dando pistas (por jugador)</label>
            <div className="segmented">
              {[1, 2, 3].map((num) => (
                <button
                  key={num}
                  type="button"
                  disabled={!isHost}
                  className={`segmented-btn ${
                    match.settings.roundsPerPlayer === num ? 'active' : ''
                  }`}
                  onClick={() => updateSettings({ roundsPerPlayer: num })}
                >
                  {num} {num === 1 ? 'Ronda' : 'Rondas'}
                </button>
              ))}
            </div>
            <p className="setting-hint">
              Total: {totalTurns} {totalTurns === 1 ? 'turno' : 'turnos'} entre{' '}
              {players.length} {players.length === 1 ? 'jugador' : 'jugadores'}.
            </p>
          </div>

          <div className="setting-group">
            <label className="setting-label">Estilo de turnos al adivinar</label>
            <div className="segmented two-col">
              <button
                type="button"
                disabled={!isHost}
                className={`segmented-btn ${
                  match.settings.turnMode === 'sequential' ? 'active' : ''
                }`}
                onClick={() => updateSettings({ turnMode: 'sequential' })}
              >
                Clásico por turnos
              </button>
              <button
                type="button"
                disabled={!isHost}
                className={`segmented-btn ${
                  match.settings.turnMode === 'simultaneous' ? 'active' : ''
                }`}
                onClick={() => updateSettings({ turnMode: 'simultaneous' })}
              >
                Simultáneo rápido
              </button>
            </div>
            <p className="setting-hint">
              {match.settings.turnMode === 'sequential'
                ? 'Reglas clásicas de Hues & Cues: se turnan en sentido horario en la Ronda 1 y en orden inverso en la Ronda 2.'
                : 'Todos colocan su ficha al mismo tiempo — ideal para grupos de 6 o más jugadores.'}
            </p>
          </div>

          {isHost ? (
            <>
              <button
                id="start-match-btn"
                type="button"
                className="btn btn-primary btn-full"
                disabled={!canStart}
                onClick={startGame}
              >
                <Play size={17} />
                Iniciar partida
              </button>
              {!canStart && (
                <p className="setting-hint" style={{ marginTop: 10, textAlign: 'center' }}>
                  <Users size={13} style={{ display: 'inline', marginRight: 5 }} />
                  Se necesitan al menos 2 jugadores — invita a un amigo o pulsa «Agregar Bot IA».
                </p>
              )}
            </>
          ) : (
            <div
              className="invite-box"
              style={{ justifyContent: 'center', marginBottom: 0 }}
            >
              <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                Esperando a que el anfitrión inicie la partida…
              </span>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
