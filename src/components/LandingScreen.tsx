import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Loader2,
  LogOut,
  Plus,
  ShieldCheck,
  Shuffle,
  Users,
} from 'lucide-react';
import { COLOR_BOARD } from '../game/colorBoard';
import {
  AVATAR_CHOICES,
  PIN_COLOR_CHOICES,
  normalizeRoomCode,
  type PlayerCustomProfile,
} from '../game/profile';

interface LandingScreenProps {
  profile: PlayerCustomProfile;
  onChangeProfile: (next: PlayerCustomProfile) => void;
  invitedRoomCode: string;
  onClearInvitedRoom: () => void;
  hostEmail: string | null;
  onSignOutHost: () => void;
  connectingAction: 'create' | 'join' | null;
  connectError: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (roomCode: string) => void;
  onPlayPractice: () => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  profile,
  onChangeProfile,
  invitedRoomCode,
  onClearInvitedRoom,
  hostEmail,
  onSignOutHost,
  connectingAction,
  connectError,
  onCreateRoom,
  onJoinRoom,
  onPlayPractice,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const busy = connectingAction !== null;

  // Muestra curada de 15 tonos de la fila central vibrante del tablero OKLCH
  const ribbonSwatches = useMemo(() => {
    const midRow = COLOR_BOARD[7];
    return midRow.filter((_, idx) => idx % 2 === 0);
  }, []);

  const handleRandomizeLook = () => {
    const nextAvatar =
      AVATAR_CHOICES[Math.floor(Math.random() * AVATAR_CHOICES.length)];
    const nextColor =
      PIN_COLOR_CHOICES[Math.floor(Math.random() * PIN_COLOR_CHOICES.length)].hex;
    onChangeProfile({
      ...profile,
      avatarEmoji: nextAvatar,
      color: nextColor,
    });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeRoomCode(joinCode);
    if (!clean) return;
    onJoinRoom(clean);
  };

  return (
    <div className="landing-page">
      <div className="landing-card">
        <div className="landing-ribbon" aria-hidden="true">
          {ribbonSwatches.map((cell) => (
            <div
              key={cell.id}
              className="landing-ribbon-cell"
              style={{ '--crayon-color': cell.hex } as React.CSSProperties}
              title={`${cell.id} (${cell.hex})`}
            />
          ))}
        </div>

        <div className="landing-body">
          <div className="landing-brand">
            <img
              src="/logo.webp"
              alt="Loyolas"
              className="landing-logo"
              width={250}
              height={175}
            />
            <h1 className="sr-only">Loyolas</h1>
          </div>

          <p className="landing-subtitle">
            Un juego multijugador por turnos para adivinar colores inspirado en Hues &amp; Cues.
          </p>

          {invitedRoomCode && (
            <div className="invite-banner" role="status">
              <div>
                <div className="invite-banner-label">Invitación a sala</div>
                <div className="invite-banner-code mono">{invitedRoomCode}</div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClearInvitedRoom}
              >
                Cambiar
              </button>
            </div>
          )}

          {/* Selector de perfil personalizado */}
          <div className="profile-builder">
            <div className="profile-top-row">
              <div
                className="profile-preview-avatar"
                style={{ backgroundColor: profile.color }}
                aria-hidden="true"
              >
                <span>{profile.avatarEmoji}</span>
              </div>
              <div className="profile-name-field">
                <label htmlFor="player-name-input" className="profile-field-label">
                  Tu apodo
                </label>
                <input
                  id="player-name-input"
                  type="text"
                  className="text-input"
                  placeholder="¿Cómo te llamas?"
                  value={profile.name}
                  onChange={(e) =>
                    onChangeProfile({ ...profile, name: e.target.value })
                  }
                  maxLength={18}
                  autoComplete="nickname"
                />
              </div>
              <button
                type="button"
                className="icon-btn"
                title="Combinación aleatoria"
                aria-label="Elegir avatar y color aleatorios"
                onClick={handleRandomizeLook}
                style={{ alignSelf: 'flex-end', height: 42, width: 42 }}
              >
                <Shuffle size={16} />
              </button>
            </div>

            <div className="profile-picker-group">
              <span className="profile-field-label">Avatar</span>
              <div className="avatar-grid" role="radiogroup" aria-label="Elegir avatar">
                {AVATAR_CHOICES.map((emoji) => {
                  const active = profile.avatarEmoji === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`avatar-chip ${active ? 'active' : ''}`}
                      onClick={() =>
                        onChangeProfile({ ...profile, avatarEmoji: emoji })
                      }
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="profile-picker-group">
              <span className="profile-field-label">Color de tu ficha</span>
              <div className="color-dot-row" role="radiogroup" aria-label="Elegir color de ficha">
                {PIN_COLOR_CHOICES.map((c) => {
                  const active = profile.color === c.hex;
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={c.label}
                      title={c.label}
                      className={`color-dot-chip ${active ? 'active' : ''}`}
                      style={{ backgroundColor: c.hex }}
                      onClick={() =>
                        onChangeProfile({ ...profile, color: c.hex })
                      }
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Acciones para crear o unirse a sala */}
          <div className="landing-actions">
            {invitedRoomCode ? (
              <button
                id="join-invited-btn"
                type="button"
                className="btn btn-primary btn-full"
                disabled={busy}
                onClick={() => onJoinRoom(invitedRoomCode)}
              >
                {connectingAction === 'join' ? (
                  <>
                    <Loader2 size={18} className="spin" />
                    Entrando a la sala {invitedRoomCode}…
                  </>
                ) : (
                  <>
                    <Users size={18} />
                    Unirse a la sala {invitedRoomCode}
                  </>
                )}
              </button>
            ) : (
              <>
                <button
                  id="play-online-btn"
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={busy}
                  onClick={onCreateRoom}
                >
                  {connectingAction === 'create' ? (
                    <>
                      <Loader2 size={18} className="spin" />
                      {hostEmail ? 'Creando sala…' : 'Verificando anfitrión con Google…'}
                    </>
                  ) : (
                    <>
                      <Plus size={18} />
                      {hostEmail ? 'Crear sala en línea' : 'Crear sala (acceso anfitrión)'}
                    </>
                  )}
                </button>

                {hostEmail ? (
                  <div className="host-auth-bar">
                    <span className="host-auth-status">
                      <ShieldCheck size={14} />
                      Anfitrión: {hostEmail}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={onSignOutHost}
                      style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                    >
                      <LogOut size={13} />
                      Salir
                    </button>
                  </div>
                ) : (
                  <p className="host-auth-hint">
                    Solo el anfitrión inicia sesión con Google · tus amigos se unen con el código sin crear cuenta.
                  </p>
                )}

                <form className="join-code-row" onSubmit={handleJoinSubmit}>
                  <input
                    id="join-code-input"
                    type="text"
                    className="text-input mono"
                    placeholder="Código (ej. K7M9)"
                    value={joinCode}
                    onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                    maxLength={8}
                    autoCapitalize="characters"
                    autoComplete="off"
                  />
                  <button
                    id="join-room-btn"
                    type="submit"
                    className="btn btn-secondary"
                    disabled={busy || joinCode.trim().length < 2}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    {connectingAction === 'join' ? (
                      <Loader2 size={16} className="spin" />
                    ) : (
                      <>
                        Unirse
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </form>
              </>
            )}

            <div className="landing-divider">o juega sin amigos conectados</div>

            <button
              id="play-practice-btn"
              type="button"
              className="btn btn-secondary btn-full"
              disabled={busy}
              onClick={onPlayPractice}
            >
              <Bot size={17} />
              Practicar solo contra Bots
            </button>
          </div>

          {connectError && <div className="landing-error">{connectError}</div>}
        </div>
      </div>
    </div>
  );
};
