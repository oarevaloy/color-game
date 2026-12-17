import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  FastForward,
  Send,
  Sparkles,
} from 'lucide-react';
import { getCellById } from '../game/colorBoard';
import { validateCue } from '../game/rules';
import type { GameEngine } from '../game/useGameEngine';

interface TurnPanelProps {
  engine: GameEngine;
  selectedCellId: string | null;
  onSelectCell: (cellId: string | null) => void;
}

export const TurnPanel: React.FC<TurnPanelProps> = ({
  engine,
  selectedCellId,
  onSelectCell,
}) => {
  const {
    match,
    players,
    isHost,
    isMyTurnToGiveCue,
    isMyTurnToGuess,
    activeGuesserId,
    submitCue1,
    submitGuess,
    submitCue2,
    skipCue2,
    nextTurn,
  } = engine;

  const [cueInput, setCueInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const cueGiver = playerMap.get(match.cueGiverId);
  const activeGuesser = activeGuesserId ? playerMap.get(activeGuesserId) : null;

  // Atajo de teclado Enter para confirmar jugada en computadora
  useEffect(() => {
    if (!isMyTurnToGuess || !selectedCellId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        submitGuess(selectedCellId);
        onSelectCell(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurnToGuess, selectedCellId, submitGuess, onSelectCell]);

  const handleCue1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    const target =
      selectedCellId && match.cardChoices.includes(selectedCellId)
        ? selectedCellId
        : match.cardChoices[0];
    if (!target) return;

    const check = validateCue(cueInput, 1);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Pista no válida.');
      return;
    }
    setErrorMsg(null);
    submitCue1(target, cueInput);
    setCueInput('');
    onSelectCell(null);
  };

  const handleCue2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCue(cueInput, 2);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Pista no válida.');
      return;
    }
    setErrorMsg(null);
    submitCue2(cueInput);
    setCueInput('');
  };

  const handleConfirmGuess = () => {
    if (!selectedCellId) return;
    submitGuess(selectedCellId);
    onSelectCell(null);
  };

  // ------------------------------------------------------------------
  // FASE: PISTA 1
  // ------------------------------------------------------------------
  if (match.phase === 'cue1') {
    if (isMyTurnToGiveCue) {
      const chosenId =
        selectedCellId && match.cardChoices.includes(selectedCellId)
          ? selectedCellId
          : match.cardChoices[0];

      return (
        <div className="turn-card">
          <div className="phase-eyebrow">
            <span className="phase-label">Tu turno · Das pistas</span>
            <span className="tiny-tag giver">Paso 1 de 2</span>
          </div>
          <h2 className="turn-headline">Elige un color secreto y da 1 palabra</h2>
          <p className="turn-desc">
            Selecciona uno de tus 4 tonos abajo (numerados del 1 al 4 en el tablero) y descríbelo con una sola palabra evocadora.
          </p>

          <div className="secret-card-grid">
            {match.cardChoices.map((cellId, idx) => {
              const cell = getCellById(cellId);
              if (!cell) return null;
              const isSelected = chosenId === cellId;
              return (
                <button
                  key={cellId}
                  type="button"
                  id={`card-choice-${idx + 1}`}
                  className={`pantone-option ${isSelected ? 'selected' : ''}`}
                  onClick={() => onSelectCell(cellId)}
                >
                  <div
                    className="pantone-swatch"
                    style={{ backgroundColor: cell.hex }}
                  >
                    <span className="pantone-index">{idx + 1}</span>
                    {isSelected && (
                      <span className="pantone-index">
                        <Check size={12} />
                      </span>
                    )}
                  </div>
                  <div className="pantone-meta">
                    <span>{cell.id}</span>
                    <span className="pantone-hex">{cell.hex}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <form className="cue-form" onSubmit={handleCue1Submit}>
            <input
              id="cue1-input"
              type="text"
              className="text-input"
              placeholder="1 palabra (ej. Flamenco, Matcha)"
              value={cueInput}
              onChange={(e) => {
                setCueInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              maxLength={36}
              autoComplete="off"
            />
            {errorMsg && <div className="validation-msg">{errorMsg}</div>}
            <button
              id="submit-cue1-btn"
              type="submit"
              className="btn btn-primary btn-full"
              disabled={!cueInput.trim()}
            >
              <Send size={16} />
              Enviar pista de 1 palabra
            </button>
          </form>
        </div>
      );
    }

    return (
      <div className="turn-card">
        <div className="phase-eyebrow">
          <span className="phase-label calm">Esperando pista</span>
        </div>
        <h2 className="turn-headline">
          {cueGiver?.name ?? 'El jugador'} está eligiendo un color secreto…
        </h2>
        <p className="turn-desc">
          ¡Prepárate! En cuanto envíe su pista de 1 palabra, colocarás tu primera ficha en el espectro de 480 tonos.
        </p>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // FASE: ADIVINAR RONDA 1 Y RONDA 2
  // ------------------------------------------------------------------
  if (match.phase === 'guess1' || match.phase === 'guess2') {
    const roundNum: 1 | 2 = match.phase === 'guess1' ? 1 : 2;
    const selectedCell = getCellById(selectedCellId);
    const placedCount = match.markers.filter((m) => m.round === roundNum).length;
    const totalGuessers = match.guessQueue.length;
    const secretCell =
      match.cueGiverId === engine.me?.id ? getCellById(match.targetCellId) : null;

    return (
      <div className="turn-card">
        <div className="phase-eyebrow">
          <span className={`phase-label ${isMyTurnToGuess ? '' : 'calm'}`}>
            {isMyTurnToGuess
              ? `Tu turno · Ronda ${roundNum}`
              : `Ronda ${roundNum} · ${placedCount}/${totalGuessers} fichas`}
          </span>
          <span className="tiny-tag">
            {roundNum === 2 ? 'Orden inverso' : 'Sentido horario'}
          </span>
        </div>

        <div className="cue-display-box">
          <div className="cue-row">
            <span className="cue-tag">Pista 1 · {cueGiver?.name}</span>
            <span className="cue-word">«{match.cue1}»</span>
          </div>
          {match.cue2 && (
            <div className="cue-row">
              <span className="cue-tag">Pista 2</span>
              <span className="cue-word">«{match.cue2}»</span>
            </div>
          )}
        </div>

        {secretCell && (
          <div className="selection-preview">
            <div
              className="selection-swatch-lg"
              style={{ backgroundColor: secretCell.hex }}
            />
            <div className="selection-info">
              <div className="selection-coord mono">
                Secreto: {secretCell.id}
              </div>
              <div className="selection-sub">
                Solo tú ves este tono · ¡observa dónde caen las fichas!
              </div>
            </div>
          </div>
        )}

        {isMyTurnToGuess ? (
          <>
            {selectedCell ? (
              <div className="selection-preview">
                <div
                  className="selection-swatch-lg"
                  style={{ backgroundColor: selectedCell.hex }}
                />
                <div className="selection-info">
                  <div className="selection-coord mono">{selectedCell.id}</div>
                  <div className="selection-sub">
                    Listo para colocar tu ficha de Ronda {roundNum} aquí
                  </div>
                </div>
              </div>
            ) : (
              <p className="turn-desc">
                Toca cualquier tono libre del tablero para previsualizarlo y luego confirma abajo.
              </p>
            )}

            <button
              id="confirm-guess-btn"
              type="button"
              className="btn btn-accent btn-full"
              disabled={!selectedCell}
              onClick={handleConfirmGuess}
            >
              <Check size={17} />
              {selectedCell
                ? `Confirmar ${selectedCell.id}`
                : 'Selecciona un color en el tablero'}
            </button>
          </>
        ) : (
          <p className="turn-desc">
            {match.cueGiverId === engine.me?.id
              ? activeGuesser
                ? `${activeGuesser.name} está eligiendo su tono de Ronda ${roundNum}…`
                : `Los jugadores están colocando sus fichas de Ronda ${roundNum}…`
              : activeGuesser
              ? `Esperando a que ${activeGuesser.name} coloque su ficha…`
              : 'Esperando a que los demás coloquen su ficha…'}
          </p>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------------
  // FASE: PISTA 2
  // ------------------------------------------------------------------
  if (match.phase === 'cue2') {
    const secretCell = getCellById(match.targetCellId);

    if (isMyTurnToGiveCue) {
      return (
        <div className="turn-card">
          <div className="phase-eyebrow">
            <span className="phase-label">Tu turno · Das pistas</span>
            <span className="tiny-tag giver">Paso 2 de 2</span>
          </div>
          <h2 className="turn-headline">Acércalos más con una 2.ª pista</h2>

          {secretCell && (
            <div className="selection-preview">
              <div
                className="selection-swatch-lg"
                style={{ backgroundColor: secretCell.hex }}
              />
              <div className="selection-info">
                <div className="selection-coord mono">
                  Objetivo: {secretCell.id}
                </div>
                <div className="selection-sub">Pista 1: «{match.cue1}»</div>
              </div>
            </div>
          )}

          <p className="turn-desc">
            Mira dónde cayeron las fichas y da hasta <strong>2 palabras</strong> para guiarlos hacia tu marco 3×3, o salta directo a la revelación.
          </p>

          <form className="cue-form" onSubmit={handleCue2Submit}>
            <input
              id="cue2-input"
              type="text"
              className="text-input"
              placeholder="1–2 palabras (ej. Atardecer coral)"
              value={cueInput}
              onChange={(e) => {
                setCueInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              maxLength={36}
              autoComplete="off"
            />
            {errorMsg && <div className="validation-msg">{errorMsg}</div>}
            <button
              id="submit-cue2-btn"
              type="submit"
              className="btn btn-primary btn-full"
              disabled={!cueInput.trim()}
            >
              <Send size={16} />
              Enviar 2.ª pista
            </button>
            <button
              id="skip-cue2-btn"
              type="button"
              className="btn btn-secondary btn-full"
              onClick={skipCue2}
            >
              <FastForward size={16} />
              Saltar y revelar ahora
            </button>
          </form>
        </div>
      );
    }

    return (
      <div className="turn-card">
        <div className="phase-eyebrow">
          <span className="phase-label calm">Ronda 1 completada</span>
        </div>
        <div className="cue-display-box">
          <div className="cue-row">
            <span className="cue-tag">Pista 1</span>
            <span className="cue-word">«{match.cue1}»</span>
          </div>
        </div>
        <h2 className="turn-headline">
          {cueGiver?.name ?? 'El jugador'} está preparando la 2.ª pista…
        </h2>
        <p className="turn-desc">
          A continuación todos colocarán una segunda ficha en orden inverso antes de revelar el marco 3×3.
        </p>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // FASE: REVELACIÓN
  // ------------------------------------------------------------------
  if (match.phase === 'reveal' && match.lastSummary) {
    const summary = match.lastSummary;
    const targetCell = getCellById(summary.targetCellId);
    const canAdvance = isHost || match.cueGiverId === engine.me?.id;
    const isFinalTurn = match.turnIndex + 1 >= match.totalTurns;

    const awardedEntries = Object.entries(summary.pointsAwarded)
      .filter(([, pts]) => pts > 0)
      .sort((a, b) => b[1] - a[1]);

    return (
      <div className="turn-card">
        <div className="phase-eyebrow">
          <span className="phase-label success">
            <Eye size={13} style={{ display: 'inline', marginRight: 5 }} />
            Color revelado
          </span>
          <span className="tiny-tag">
            Turno {match.turnIndex + 1} / {match.totalTurns}
          </span>
        </div>

        {targetCell && (
          <div className="reveal-target-card">
            <div
              className="reveal-swatch"
              style={{ backgroundColor: targetCell.hex }}
            />
            <div>
              <div className="selection-coord mono">
                {targetCell.id} · {targetCell.hex}
              </div>
              <div className="selection-sub">
                «{summary.cue1}»
                {summary.cue2 ? ` → «${summary.cue2}»` : ''}
              </div>
            </div>
          </div>
        )}

        <div className="round-awards-list">
          {awardedEntries.length > 0 ? (
            awardedEntries.map(([playerId, pts]) => {
              const p = playerMap.get(playerId);
              const isGiver = playerId === summary.cueGiverId;
              const isExact = summary.exactHits.includes(playerId);
              return (
                <div key={playerId} className="award-row">
                  <span>
                    <strong>{p?.name ?? 'Jugador'}</strong>
                    {isGiver && ' (Pistas)'}
                    {isExact && ' · ¡Exacto!'}
                  </span>
                  <span className="award-pts">
                    +{pts} {pts === 1 ? 'pt' : 'pts'}
                  </span>
                </div>
              );
            })
          ) : (
            <p className="turn-desc">
              Nadie cayó dentro de la zona de puntuación este turno — ¡tono difícil!
            </p>
          )}
        </div>

        {canAdvance ? (
          <button
            id="next-turn-btn"
            type="button"
            className="btn btn-primary btn-full"
            onClick={nextTurn}
          >
            {isFinalTurn ? (
              <>
                <Sparkles size={16} />
                Ver resultados finales
              </>
            ) : (
              <>
                Siguiente turno
                <ArrowRight size={16} />
              </>
            )}
          </button>
        ) : (
          <p className="turn-desc">
            Esperando a que {cueGiver?.name ?? 'el anfitrión'} pase al siguiente turno…
          </p>
        )}
      </div>
    );
  }

  return null;
};
