import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Moon, Sun, ZoomIn, ZoomOut } from 'lucide-react';
import {
  BOARD_COLS,
  COLOR_BOARD,
  ROW_LABELS,
  coordsFromCellId,
  getCellById,
  type BoardCell,
} from '../game/colorBoard';
import { getScoringZone } from '../game/rules';
import { soundFx } from '../game/sound';
import type { GameEngine } from '../game/useGameEngine';
import type { PlayerMarker, UnifiedPlayer } from '../game/types';

interface ColorBoardProps {
  engine: GameEngine;
  selectedCellId: string | null;
  onSelectCell: (cellId: string) => void;
  onQuickConfirmCell?: (cellId: string) => void;
}

type BoardBackgroundMode = 'dark' | 'light';

const BOARD_BG_STORAGE_KEY = 'loyolas_board_bg_v1';

function loadSavedBoardBg(): BoardBackgroundMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(BOARD_BG_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

const ZOOM_PRESETS = [
  { label: 'Ajustar', scale: 1 },
  { label: '1.8×', scale: 1.8 },
  { label: '2.6×', scale: 2.6 },
] as const;

function getPlayerInitials(player: UnifiedPlayer | undefined): string {
  if (!player) return '?';
  if (player.avatarEmoji) return player.avatarEmoji;
  const parts = player.name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return player.name.slice(0, 2).toUpperCase();
}

export const ColorBoard: React.FC<ColorBoardProps> = ({
  engine,
  selectedCellId,
  onSelectCell,
  onQuickConfirmCell,
}) => {
  const { match, players, isMyTurnToGuess, isMyTurnToGiveCue, canSeeSecretTarget } = engine;
  const [hoveredCell, setHoveredCell] = useState<BoardCell | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 1.8 : 1
  );
  const [boardBg, setBoardBg] = useState<BoardBackgroundMode>(() => loadSavedBoardBg());

  const handleChangeBoardBg = (mode: BoardBackgroundMode) => {
    setBoardBg(mode);
    try {
      window.localStorage.setItem(BOARD_BG_STORAGE_KEY, mode);
    } catch {
      // ignorar
    }
  };

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);

  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  const markerByCell = useMemo(() => {
    const map = new Map<string, PlayerMarker>();
    for (const m of match.markers) {
      map.set(m.cellId, m);
    }
    return map;
  }, [match.markers]);

  const cardChoiceIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    if (match.phase === 'cue1' && isMyTurnToGiveCue) {
      match.cardChoices.forEach((id, idx) => map.set(id, idx + 1));
    }
    return map;
  }, [match.phase, isMyTurnToGiveCue, match.cardChoices]);

  const isReveal = match.phase === 'reveal' || match.phase === 'gameover';
  const revealTargetId = isReveal ? match.targetCellId : null;
  const secretPreviewTargetId =
    !isReveal && canSeeSecretTarget && match.targetCellId ? match.targetCellId : null;

  const scrollToCell = (cellId: string | null) => {
    if (!cellId || !viewportRef.current) return;
    const coords = coordsFromCellId(cellId);
    if (!coords) return;
    const vp = viewportRef.current;
    const targetX = ((coords.col + 0.5) / BOARD_COLS) * vp.scrollWidth - vp.clientWidth / 2;
    const targetY = ((coords.row + 0.5) / ROW_LABELS.length) * vp.scrollHeight - vp.clientHeight / 2;
    vp.scrollTo({
      left: Math.max(0, targetX),
      top: Math.max(0, targetY),
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    if (isReveal && match.targetCellId) {
      const timer = window.setTimeout(() => scrollToCell(match.targetCellId), 120);
      return () => window.clearTimeout(timer);
    }
  }, [isReveal, match.targetCellId]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = {
        dist: Math.hypot(dx, dy),
        scale: zoomScale,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / Math.max(1, pinchStartRef.current.dist);
      const next = Math.max(1, Math.min(3, pinchStartRef.current.scale * ratio));
      setZoomScale(Number(next.toFixed(2)));
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
  };

  const handleCellClick = (cell: BoardCell) => {
    if (isMyTurnToGiveCue && match.phase === 'cue1') {
      if (match.cardChoices.includes(cell.id)) {
        soundFx.playTap();
        onSelectCell(cell.id);
      }
      return;
    }

    if (!isMyTurnToGuess) return;
    if (markerByCell.has(cell.id)) return;

    soundFx.playTap();
    onSelectCell(cell.id);
  };

  const handleCellDoubleClick = (cell: BoardCell) => {
    if (!isMyTurnToGuess || !onQuickConfirmCell) return;
    if (markerByCell.has(cell.id)) return;
    onQuickConfirmCell(cell.id);
  };

  const readoutCell = hoveredCell ?? getCellById(selectedCellId) ?? null;
  const gridWidthPercent = zoomScale <= 1 ? '100%' : `${Math.round(zoomScale * 100)}%`;

  return (
    <section className="board-frame" aria-label="Caja de 480 crayolas Loyolas">
      <div className="board-toolbar">
        <div className="board-hover-readout">
          {readoutCell ? (
            <>
              <span
                className="hover-swatch-chip"
                style={{ backgroundColor: readoutCell.hex }}
              />
              <span className="hover-coord mono">{readoutCell.id}</span>
              <span className="hover-hint mono">{readoutCell.hex}</span>
              {markerByCell.has(readoutCell.id) && (
                <span className="tiny-tag">
                  Elegido por {playerMap.get(markerByCell.get(readoutCell.id)!.playerId)?.name}
                </span>
              )}
            </>
          ) : (
            <span className="hover-hint">
              {isMyTurnToGuess
                ? 'Toca o haz clic en un tono libre para previsualizar tu jugada'
                : isMyTurnToGiveCue && match.phase === 'cue1'
                ? 'Tus 4 tonos candidatos están marcados del 1 al 4 en el tablero'
                : 'Explora los tonos para ver sus coordenadas (A1–P30)'}
            </span>
          )}
        </div>

        <div className="board-toolbar-actions">
          <div className="zoom-controls" role="group" aria-label="Fondo del tablero de crayolas">
            <button
              id="board-bg-dark-btn"
              type="button"
              className={`zoom-btn ${boardBg === 'dark' ? 'active' : ''}`}
              aria-pressed={boardBg === 'dark'}
              title="Fondo oscuro"
              onClick={() => handleChangeBoardBg('dark')}
            >
              <Moon size={13} />
              <span>Oscuro</span>
            </button>
            <button
              id="board-bg-light-btn"
              type="button"
              className={`zoom-btn ${boardBg === 'light' ? 'active' : ''}`}
              aria-pressed={boardBg === 'light'}
              title="Fondo claro"
              onClick={() => handleChangeBoardBg('light')}
            >
              <Sun size={13} />
              <span>Claro</span>
            </button>
          </div>

          <div className="zoom-controls" role="group" aria-label="Controles de zoom del tablero">
            <button
              type="button"
              className="zoom-btn"
              aria-label="Alejar"
              onClick={() => setZoomScale((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            >
              <ZoomOut size={14} />
            </button>
            {ZOOM_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={`zoom-btn ${Math.abs(zoomScale - preset.scale) < 0.25 ? 'active' : ''}`}
                onClick={() => setZoomScale(preset.scale)}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              className="zoom-btn"
              aria-label="Acercar"
              onClick={() => setZoomScale((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            >
              <ZoomIn size={14} />
            </button>
            {(revealTargetId || secretPreviewTargetId) && (
              <button
                type="button"
                className="zoom-btn"
                title="Centrar en el color objetivo"
                aria-label="Centrar en el color objetivo"
                onClick={() => scrollToCell(revealTargetId || secretPreviewTargetId)}
              >
                <Crosshair size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`board-scroll-viewport ${boardBg === 'light' ? 'tray-light' : ''}`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className={`board-grid-wrapper ${zoomScale <= 1 ? 'compact-fit' : ''}`}
          style={{ width: gridWidthPercent }}
        >
          {/* Esquina superior izquierda + Encabezados de columna 1..30 */}
          <div className="board-corner" />
          {Array.from({ length: BOARD_COLS }, (_, colIdx) => {
            const colNum = colIdx + 1;
            const isMajorCol = colNum === 1 || colNum % 5 === 0;
            return (
              <div
                key={`col-${colIdx}`}
                className={`col-header ${isMajorCol ? 'major-col' : ''}`}
              >
                {colNum}
              </div>
            );
          })}

          {/* Filas A..P */}
          {COLOR_BOARD.map((rowCells, rowIdx) => (
            <React.Fragment key={ROW_LABELS[rowIdx]}>
              <div className="row-header">{ROW_LABELS[rowIdx]}</div>
              {rowCells.map((cell) => {
                const marker = markerByCell.get(cell.id);
                const markerPlayer = marker ? playerMap.get(marker.playerId) : undefined;
                const choiceNum = cardChoiceIndexMap.get(cell.id);
                const isSelected = selectedCellId === cell.id;
                const zone = isReveal ? getScoringZone(cell.id, revealTargetId) : null;
                const isSecretPreview = secretPreviewTargetId === cell.id;

                const canInteract =
                  (isMyTurnToGuess && !marker) ||
                  (isMyTurnToGiveCue && match.phase === 'cue1' && choiceNum !== undefined);

                const dimmed = isReveal && !zone && !marker;

                const classes = ['color-cell'];
                if (canInteract) classes.push('interactive');
                if (isSelected) classes.push('selected');
                if (dimmed) classes.push('dimmed');
                if (zone === 'outer') classes.push('zone-outer');
                if (zone === 'frame') classes.push('zone-frame');
                if (zone === 'exact') classes.push('zone-exact');
                if (isSecretPreview) classes.push('secret-target-preview');
                if (choiceNum !== undefined) classes.push('card-choice');

                return (
                  <button
                    key={cell.id}
                    type="button"
                    id={`cell-${cell.id}`}
                    className={classes.join(' ')}
                    style={{ '--crayon-color': cell.hex } as React.CSSProperties}
                    aria-label={`Crayola ${cell.id}${markerPlayer ? `, elegido por ${markerPlayer.name}` : ''}`}
                    onMouseEnter={() => setHoveredCell(cell)}
                    onMouseLeave={() => setHoveredCell(null)}
                    onClick={() => handleCellClick(cell)}
                    onDoubleClick={() => handleCellDoubleClick(cell)}
                  >
                    {choiceNum !== undefined && !marker && (
                      <span
                        className="card-choice-num"
                        style={{ color: cell.textColor }}
                      >
                        {choiceNum}
                      </span>
                    )}

                    {isSecretPreview && !marker && (
                      <span className="target-bullseye-dot" />
                    )}

                    {zone === 'exact' && !marker && (
                      <span className="target-bullseye-dot" />
                    )}

                    {marker && (
                      <span
                        className="cell-pin"
                        style={{ backgroundColor: markerPlayer?.color || '#18181B' }}
                        title={`${markerPlayer?.name ?? 'Jugador'} (Ronda ${marker.round})`}
                      >
                        {getPlayerInitials(markerPlayer)}
                        <span className="cell-pin-round">{marker.round}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="board-legend">
        <div className="legend-pills">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: '#18181B' }} />
            Exacto: 3 pts
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: '#78716C' }} />
            Marco 3×3: 2 pts
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: '#C7BFB1' }} />
            Borde: 1 pt
          </span>
        </div>
        <span>Caja de 480 crayolas (16 × 30) · Pellizca o haz zoom en móvil</span>
      </div>
    </section>
  );
};
