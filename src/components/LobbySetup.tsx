import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Pencil,
  Play,
  Share2,
  Trash2,
  UserX,
  Users,
} from 'lucide-react';
import {
  AVATAR_CHOICES,
  PIN_COLOR_CHOICES,
  buildInviteUrl,
} from '../game/profile';
import { BOT_ROSTER } from '../game/rules';
import type { GameEngine } from '../game/useGameEngine';

interface LobbySetupProps {
  engine: GameEngine;
}

export const LobbySetup: React.FC<LobbySetupProps> = ({ engine }) => {
  const {
    mode,
    roomCode,
    connectionNote,
    match,
    players,
    me,
    isHost,
    updateMyProfile,
    updateSettings,
    addBot,
    removeBot,
    removePlayer,
    startGame,
  } = engine;

  const [copied, setCopied] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);

  const canAddMoreBots = match.bots.length < BOT_ROSTER.length && players.length < 10;
  const canStart = players.length >= 2;
  const inviteUrl = roomCode ? buildInviteUrl(roomCode) : '';
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl || window.location.href);
    } catch {
      // ignorar
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeShare = async () => {
    if (!canNativeShare || !roomCode) return;
    try {
      await navigator.share({
        title: 'Loyolas — Únete a mi sala',
        text: `¡Juguemos Loyolas! Entra a la sala ${roomCode}:`,
        url: inviteUrl,
      });
    } catch {
      // el usuario canceló la hoja de compartir
    }
  };

  const totalTurns = players.length * match.settings.roundsPerPlayer;

  return (
    <main className="setup-container">
      <div className="setup-grid">
        {/* Izquierda: Jugadores e invitación */}
        <section className="studio-card">
          <h2>{mode === 'online' ? 'Sala multijugador' : 'Mesa de práctica'}</h2>
          <p className="studio-card-sub">
            {mode === 'online'
              ? 'Comparte el enlace o el código de sala para que tus amigos se unan desde su celular o computadora.'
              : 'Juega al instante contra bots o invita amigos cuando quieras en el modo en línea.'}
          </p>

          {mode === 'online' && roomCode && (
            <div className="invite-box">
              <div>
                <div className="invite-code-label">Código de sala</div>
                <div className="invite-code-value mono">{roomCode}</div>
              </div>
              <div className="invite-box-actions">
                <button
                  id="copy-invite-btn"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyInvite}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? '¡Copiado!' : 'Copiar enlace'}
                </button>
                {canNativeShare && (
                  <button
                    id="share-invite-btn"
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleNativeShare}
                  >
                    <Share2 size={15} />
                    Compartir
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === 'online' && connectionNote && (
            <p className="setting-hint" style={{ marginBottom: 12 }}>
              {connectionNote}
            </p>
          )}

          <div className="setup-players-list">
            {players.map((player) => {
              const isAbsent = !player.isBot && !player.isOnline;
              return (
                <div
                  key={player.id}
                  className={`setup-player-row ${isAbsent ? 'is-offline' : ''}`}
                >
                  <div className="player-identity">
                    <div
                      className="player-avatar"
                      style={{ backgroundColor: player.color }}
                    >
                      {player.avatarEmoji ? (
                        <span>{player.avatarEmoji}</span>
                      ) : (
                        player.name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="player-name-wrap">
                      <span className="player-name">{player.name}</span>
                      {player.isMe && <span className="tiny-tag you">Tú</span>}
                      {player.isHost && <span className="tiny-tag host">Anfitrión</span>}
                      {player.isBot && <span className="tiny-tag">Bot</span>}
                      {isAbsent && <span className="tiny-tag offline">Ausente</span>}
                    </div>
                  </div>

                  {player.isMe && (
                    <button
                      id="edit-profile-toggle"
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEditingProfile((v) => !v)}
                    >
                      <Pencil size={13} />
                      {editingProfile ? 'Listo' : 'Editar'}
                    </button>
                  )}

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

                  {isHost && mode === 'online' && !player.isBot && !player.isMe && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title={`Quitar a ${player.name} de la sala`}
                      aria-label={`Quitar a ${player.name} de la sala`}
                      onClick={() => removePlayer(player.id)}
                    >
                      <UserX size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {editingProfile && me && (
            <div className="inline-profile-editor">
              <div className="profile-picker-group">
                <label htmlFor="lobby-name-input" className="profile-field-label">
                  Tu apodo
                </label>
                <input
                  id="lobby-name-input"
                  type="text"
                  className="text-input"
                  value={me.name}
                  onChange={(e) => updateMyProfile({ name: e.target.value })}
                  maxLength={18}
                />
              </div>

              <div className="profile-picker-group">
                <span className="profile-field-label">Avatar</span>
                <div className="avatar-grid compact">
                  {AVATAR_CHOICES.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className={`avatar-chip ${me.avatarEmoji === emoji ? 'active' : ''}`}
                      onClick={() => updateMyProfile({ avatarEmoji: emoji })}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="profile-picker-group">
                <span className="profile-field-label">Color de ficha</span>
                <div className="color-dot-row">
                  {PIN_COLOR_CHOICES.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      aria-label={c.label}
                      title={c.label}
                      className={`color-dot-chip ${me.color === c.hex ? 'active' : ''}`}
                      style={{ backgroundColor: c.hex }}
                      onClick={() => updateMyProfile({ color: c.hex })}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {isHost && (
            <button
              id="add-bot-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!canAddMoreBots}
              onClick={addBot}
            >
              <Bot size={15} />
              Agregar Bot ({match.bots.length}/{BOT_ROSTER.length})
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
                  Se necesitan al menos 2 jugadores — invita a un amigo o pulsa «Agregar Bot».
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
