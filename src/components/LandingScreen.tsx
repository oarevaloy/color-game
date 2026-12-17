import React, { useMemo, useState } from 'react';
import { Bot, Loader2, Users } from 'lucide-react';
import { COLOR_BOARD } from '../game/colorBoard';

interface LandingScreenProps {
  connecting: boolean;
  connectError: string | null;
  onPlayOnline: () => void;
  onPlayPractice: (playerName: string) => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  connecting,
  connectError,
  onPlayOnline,
  onPlayPractice,
}) => {
  const [practiceName, setPracticeName] = useState('');

  // Muestra curada de 15 tonos de la fila central vibrante de nuestro tablero OKLCH
  const ribbonSwatches = useMemo(() => {
    const midRow = COLOR_BOARD[7];
    return midRow.filter((_, idx) => idx % 2 === 0);
  }, []);

  return (
    <div className="landing-page">
      <div className="landing-card">
        <div className="landing-ribbon" aria-hidden="true">
          {ribbonSwatches.map((cell) => (
            <div
              key={cell.id}
              className="landing-ribbon-cell"
              style={{ backgroundColor: cell.hex }}
              title={`${cell.id} (${cell.hex})`}
            />
          ))}
        </div>

        <div className="landing-body">
          <div className="landing-brand">
            <div className="brand-mark" aria-hidden="true">
              <span style={{ background: '#E07A5F' }} />
              <span style={{ background: '#F2CC8F' }} />
              <span style={{ background: '#3D998B' }} />
              <span style={{ background: '#4F6D9A' }} />
            </div>
            <h1 className="landing-title">ChromaCue</h1>
          </div>

          <p className="landing-subtitle">
            Un juego multijugador por turnos para adivinar colores inspirado en Hues &amp; Cues.
            Describe un tono entre 480 usando solo una o dos palabras — pensado para jugar cómodo en computadora o celular.
          </p>

          <div className="landing-actions">
            <button
              id="play-online-btn"
              type="button"
              className="btn btn-primary btn-full"
              disabled={connecting}
              onClick={onPlayOnline}
            >
              {connecting ? (
                <>
                  <Loader2 size={18} className="spin" />
                  Abriendo sala en Playroom…
                </>
              ) : (
                <>
                  <Users size={18} />
                  Jugar en línea con amigos (Playroom)
                </>
              )}
            </button>

            <div className="landing-divider">o practica ahora mismo</div>

            <form
              className="landing-name-row"
              onSubmit={(e) => {
                e.preventDefault();
                onPlayPractice(practiceName || 'Tú');
              }}
            >
              <input
                id="practice-name-input"
                type="text"
                className="text-input"
                placeholder="Tu apodo (opcional)"
                value={practiceName}
                onChange={(e) => setPracticeName(e.target.value)}
                maxLength={20}
              />
              <button
                id="play-practice-btn"
                type="submit"
                className="btn btn-secondary"
                style={{ whiteSpace: 'nowrap' }}
              >
                <Bot size={17} />
                Jugar vs Bots
              </button>
            </form>
          </div>

          {connectError && <div className="landing-error">{connectError}</div>}

          <div className="landing-features">
            <div className="landing-feature">
              <strong>480 tonos OKLCH</strong>
              <span>Espectro 16×30 perceptualmente uniforme</span>
            </div>
            <div className="landing-feature">
              <strong>Turnos en línea</strong>
              <span>Salas instantáneas con PlayroomKit</span>
            </div>
            <div className="landing-feature">
              <strong>Listo para móvil</strong>
              <span>Zoom táctil y confirmación sin errores</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
