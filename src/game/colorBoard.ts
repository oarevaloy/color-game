export const BOARD_ROWS = 16;
export const BOARD_COLS = 30;
export const ROW_LABELS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H',
  'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P',
] as const;

export interface BoardCell {
  row: number;
  col: number;
  id: string; // e.g. "G14"
  hex: string;
  rgb: [number, number, number];
  textColor: '#18181B' | '#FFFFFF';
  hueDeg: number;
  lightness: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function linearToSrgb(c: number): number {
  const clamped = clamp01(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

/**
 * Converts OKLCH (L in [0,1], C >= 0, h in degrees) to linear RGB,
 * binary-searching chroma downward if out of sRGB gamut so hue & lightness stay smooth.
 */
function oklchToLinearRgb(L: number, C: number, hDeg: number): [number, number, number] {
  const hRad = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return [r, g, bl];
}

function isInGamut([r, g, b]: [number, number, number]): boolean {
  const eps = 1e-4;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

function oklchToSrgb(L: number, targetC: number, hDeg: number): [number, number, number] {
  let rgb = oklchToLinearRgb(L, targetC, hDeg);
  if (!isInGamut(rgb)) {
    let low = 0;
    let high = targetC;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      const candidate = oklchToLinearRgb(L, mid, hDeg);
      if (isInGamut(candidate)) {
        low = mid;
        rgb = candidate;
      } else {
        high = mid;
      }
    }
  }

  return [
    Math.round(linearToSrgb(rgb[0]) * 255),
    Math.round(linearToSrgb(rgb[1]) * 255),
    Math.round(linearToSrgb(rgb[2]) * 255),
  ];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function cellIdFromCoords(row: number, col: number): string {
  return `${ROW_LABELS[row]}${col + 1}`;
}

export function coordsFromCellId(id: string): { row: number; col: number } | null {
  const match = /^([A-P])(\d{1,2})$/i.exec(id.trim());
  if (!match) return null;
  const row = ROW_LABELS.indexOf(match[1].toUpperCase() as (typeof ROW_LABELS)[number]);
  const col = parseInt(match[2], 10) - 1;
  if (row < 0 || row >= BOARD_ROWS || col < 0 || col >= BOARD_COLS) return null;
  return { row, col };
}

/**
 * Generates the 16x30 (480-swatch) perceptually smooth ChromaCue board.
 * Columns sweep smoothly across the full hue spectrum from coral-rose through
 * amber, sunlit yellow, verdant green, aqua, cobalt, indigo, and berry-magenta.
 * Rows flow from luminous airy tints (A) through vibrant studio midtones (F-K)
 * to deep rich shades (P), with subtle chroma sculpting so every square is distinct.
 */
function buildColorBoard(): BoardCell[][] {
  const grid: BoardCell[][] = [];

  for (let row = 0; row < BOARD_ROWS; row++) {
    const rowCells: BoardCell[] = [];
    const rowNorm = row / (BOARD_ROWS - 1); // 0 (top/light) -> 1 (bottom/dark)

    // Smooth non-linear lightness ramp from airy pastel (0.93) to deep rich shade (0.27)
    const baseL = 0.925 - rowNorm * 0.65;

    // Chroma peaks in the middle rows and tapers gracefully at the pale top & deep bottom
    const chromaBell = Math.sin(Math.pow(rowNorm, 0.85) * Math.PI);
    const targetC = 0.045 + 0.175 * chromaBell;

    for (let col = 0; col < BOARD_COLS; col++) {
      // Sweep full 360° hue wheel starting around warm red-rose (18° in OKLCH)
      const colNorm = col / BOARD_COLS;
      const hueDeg = (18 + colNorm * 360) % 360;

      // Slight vertical hue drift (warm-to-cool micro-shift) like fine art swatch books
      const subtleHueShift = (rowNorm - 0.5) * 6;
      const finalHue = (hueDeg + subtleHueShift + 360) % 360;

      // Keep yellows slightly brighter in upper rows so they stay cheerful instead of olive
      const yellowProximity = Math.max(0, 1 - Math.abs(((finalHue - 98 + 540) % 360) - 180) / 45);
      const adjustedL = clamp01(baseL + yellowProximity * (1 - rowNorm * 0.7) * 0.045);

      const rgb = oklchToSrgb(adjustedL, targetC, finalHue);
      const hex = rgbToHex(rgb);
      const lum = relativeLuminance(rgb);

      rowCells.push({
        row,
        col,
        id: cellIdFromCoords(row, col),
        hex,
        rgb,
        textColor: lum > 0.36 ? '#18181B' : '#FFFFFF',
        hueDeg: finalHue,
        lightness: adjustedL,
      });
    }
    grid.push(rowCells);
  }

  return grid;
}

export const COLOR_BOARD: BoardCell[][] = buildColorBoard();
export const FLAT_CELLS: BoardCell[] = COLOR_BOARD.flat();

const CELL_LOOKUP = new Map<string, BoardCell>(
  FLAT_CELLS.map((cell) => [cell.id, cell])
);

export function getCellById(id: string | null | undefined): BoardCell | undefined {
  if (!id) return undefined;
  return CELL_LOOKUP.get(id);
}

/**
 * Deals 4 distinct secret color candidates from different quadrants of the board
 * so the Cue Giver always gets an interesting variety of hues & values to choose from.
 * Avoids the outermost 1-cell border only gently (every square is valid, but
 * biasing slightly inward keeps the 3x3 frame lush and fair; edge squares still possible).
 */
export function dealColorCard(excludeIds: string[] = []): string[] {
  const excluded = new Set(excludeIds);
  const quadrants = [
    { rMin: 1, rMax: 7, cMin: 1, cMax: 14 },
    { rMin: 1, rMax: 7, cMin: 15, cMax: 28 },
    { rMin: 8, rMax: 14, cMin: 1, cMax: 14 },
    { rMin: 8, rMax: 14, cMin: 15, cMax: 28 },
  ];

  // Shuffle quadrants for unpredictability
  for (let i = quadrants.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [quadrants[i], quadrants[j]] = [quadrants[j], quadrants[i]];
  }

  const picked: string[] = [];
  for (const q of quadrants) {
    const candidates: BoardCell[] = [];
    for (let r = q.rMin; r <= q.rMax; r++) {
      for (let c = q.cMin; c <= q.cMax; c++) {
        const cell = COLOR_BOARD[r][c];
        if (!excluded.has(cell.id) && !picked.includes(cell.id)) {
          candidates.push(cell);
        }
      }
    }
    const pool = candidates.length > 0 ? candidates : FLAT_CELLS.filter((c) => !picked.includes(c.id));
    const choice = pool[Math.floor(Math.random() * pool.length)];
    picked.push(choice.id);
  }

  return picked;
}
