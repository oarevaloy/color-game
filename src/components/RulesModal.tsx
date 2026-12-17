import React from 'react';
import { X } from 'lucide-react';

interface RulesModalProps {
  onClose: () => void;
}

const SCORING_GRID = [
  1, 1, 1, 1, 1,
  1, 2, 2, 2, 1,
  1, 2, 3, 2, 1,
  1, 2, 2, 2, 1,
  1, 1, 1, 1, 1,
];

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Cómo jugar a ChromaCue"
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Cómo jugar a ChromaCue</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Cerrar reglas"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="rules-steps">
          <div className="rules-step">
            <span className="rules-step-num">1</span>
            <div>
              <strong>Da una pista de 1 palabra</strong>
              <p>
                Quien da las pistas elige 1 de los 4 tonos secretos de su carta y escribe una sola palabra evocadora — ¡sin nombres básicos de colores ni coordenadas del tablero!
              </p>
            </div>
          </div>

          <div className="rules-step">
            <span className="rules-step-num">2</span>
            <div>
              <strong>Coloquen fichas en la Ronda 1</strong>
              <p>
                Los demás jugadores se turnan en sentido horario para colocar su primera ficha en cualquier casilla libre del espectro de 480 colores. No puede haber dos fichas en la misma casilla.
              </p>
            </div>
          </div>

          <div className="rules-step">
            <span className="rules-step-num">3</span>
            <div>
              <strong>Afina con una 2.ª pista y Ronda 2</strong>
              <p>
                Al ver dónde cayeron las fichas, quien da las pistas puede escribir una segunda pista (de hasta 2 palabras). Luego todos colocan una segunda ficha en <em>orden inverso</em>.
              </p>
            </div>
          </div>
        </div>

        <div className="scoring-diagram" aria-label="Diagrama del marco de puntuación 3x3">
          {SCORING_GRID.map((pts, idx) => (
            <div key={idx} className={`scoring-sq pt${pts}`}>
              +{pts}
            </div>
          ))}
        </div>

        <p className="turn-desc" style={{ marginBottom: 16 }}>
          <strong>Puntuación:</strong> Tono exacto = <strong>3 pts</strong> · Dentro del marco 3×3 = <strong>2 pts</strong> · Borde exterior del marco = <strong>1 pt</strong>. ¡Quien da las pistas gana <strong>1 pt</strong> por cada ficha dentro del marco 3×3 (máximo 9 pts)!
        </p>

        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={onClose}
        >
          ¡Entendido!
        </button>
      </div>
    </div>
  );
};
