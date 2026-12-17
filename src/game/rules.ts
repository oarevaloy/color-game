import {
  BOARD_COLS,
  BOARD_ROWS,
  COLOR_BOARD,
  coordsFromCellId,
  getCellById,
} from './colorBoard';
import type { BotParticipant, PlayerMarker, RoundScoreSummary } from './types';

/**
 * Distancia de Chebyshev entre dos casillas en el tablero 16x30:
 * 0 = coincidencia exacta (3 pts)
 * 1 = dentro del marco de puntuación 3x3 (2 pts)
 * 2 = tocando el borde exterior del marco 3x3 (1 pt)
 * 3+ = fuera de la zona de puntuación (0 pts)
 */
export function getCellDistance(cellA: string, cellB: string): number {
  const a = coordsFromCellId(cellA);
  const b = coordsFromCellId(cellB);
  if (!a || !b) return 999;
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

export function getPointsForDistance(distance: number): number {
  if (distance === 0) return 3;
  if (distance === 1) return 2;
  if (distance === 2) return 1;
  return 0;
}

export function getScoringZone(
  cellId: string,
  targetCellId: string | null
): 'exact' | 'frame' | 'outer' | null {
  if (!targetCellId) return null;
  const dist = getCellDistance(cellId, targetCellId);
  if (dist === 0) return 'exact';
  if (dist === 1) return 'frame';
  if (dist === 2) return 'outer';
  return null;
}

/**
 * Calcula los puntos auténticos al estilo Hues & Cues:
 * - Cada ficha de un adivinador suma 3 (exacto), 2 (marco 3x3) o 1 (borde exterior)
 * - Quien da pistas suma 1 punto por cada ficha dentro del marco 3x3 (distancia <= 1), máximo 9 pts
 */
export function calculateRoundScores(
  turnNumber: number,
  cueGiverId: string,
  targetCellId: string,
  cue1: string,
  cue2: string,
  markers: PlayerMarker[]
): RoundScoreSummary {
  const pointsAwarded: Record<string, number> = {};
  const exactHits: string[] = [];
  const frameHits: string[] = [];
  const outerHits: string[] = [];

  let markersInsideFrame = 0;

  for (const marker of markers) {
    const dist = getCellDistance(marker.cellId, targetCellId);
    const pts = getPointsForDistance(dist);
    if (pts > 0) {
      pointsAwarded[marker.playerId] = (pointsAwarded[marker.playerId] || 0) + pts;
    }
    if (dist === 0) {
      exactHits.push(marker.playerId);
      markersInsideFrame += 1;
    } else if (dist === 1) {
      frameHits.push(marker.playerId);
      markersInsideFrame += 1;
    } else if (dist === 2) {
      outerHits.push(marker.playerId);
    }
  }

  const cueGiverPts = Math.min(9, markersInsideFrame);
  if (cueGiverPts > 0) {
    pointsAwarded[cueGiverId] = (pointsAwarded[cueGiverId] || 0) + cueGiverPts;
  }

  return {
    turnNumber,
    cueGiverId,
    targetCellId,
    cue1,
    cue2,
    pointsAwarded,
    exactHits,
    frameHits,
    outerHits,
  };
}

/**
 * Devuelve el orden de los adivinadores empezando por quien sigue a quien da pistas.
 * Ronda 1 va en sentido horario; Ronda 2 invierte el orden.
 */
export function buildGuessQueue(
  playerOrder: string[],
  cueGiverId: string,
  round: 1 | 2
): string[] {
  const idx = playerOrder.indexOf(cueGiverId);
  if (idx === -1) return playerOrder.filter((id) => id !== cueGiverId);

  const clockwise: string[] = [];
  for (let offset = 1; offset < playerOrder.length; offset++) {
    clockwise.push(playerOrder[(idx + offset) % playerOrder.length]);
  }
  return round === 1 ? clockwise : [...clockwise].reverse();
}

const FORBIDDEN_BASIC_COLORS = new Set([
  // Español (sin acentos para normalizar)
  'rojo',
  'roja',
  'rojos',
  'rojas',
  'azul',
  'azules',
  'verde',
  'verdes',
  'amarillo',
  'amarilla',
  'amarillos',
  'amarillas',
  'naranja',
  'naranjas',
  'anaranjado',
  'anaranjada',
  'morado',
  'morada',
  'morados',
  'moradas',
  'purpura',
  'violeta',
  'lila',
  'rosa',
  'rosado',
  'rosada',
  'marron',
  'cafe',
  'negro',
  'negra',
  'blanco',
  'blanca',
  'gris',
  'grises',
  'cian',
  'magenta',
  'turquesa',
  'indigo',
  'celeste',
  'fucsia',
  'beige',
  // Inglés (por si acaso)
  'red',
  'blue',
  'green',
  'yellow',
  'orange',
  'purple',
  'pink',
  'brown',
  'black',
  'white',
  'gray',
  'grey',
  'cyan',
  'violet',
  'teal',
  'turquoise',
]);

function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

export interface CueValidationResult {
  valid: boolean;
  error?: string;
  warning?: string;
}

export function validateCue(raw: string, maxWords: 1 | 2): CueValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Escribe una pista antes de enviarla.' };
  }
  if (trimmed.length > 36) {
    return { valid: false, error: 'Mantén tu pista en menos de 36 caracteres.' };
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length > maxWords) {
    return {
      valid: false,
      error:
        maxWords === 1
          ? 'La primera pista debe ser una sola palabra (sin espacios).'
          : 'La segunda pista puede tener como máximo dos palabras.',
    };
  }

  // Bloquear coordenadas directas del tablero como "G14" o "B2"
  for (const w of words) {
    if (/^[a-p]\d{1,2}$/i.test(w)) {
      return {
        valid: false,
        error: 'No se permiten coordenadas del tablero como "G14".',
      };
    }
  }

  const normalizedWords = words.map(normalizeWord);
  if (normalizedWords.some((w) => FORBIDDEN_BASIC_COLORS.has(w))) {
    return {
      valid: false,
      error: 'Regla clásica: evita nombres básicos de colores (prueba objetos, lugares o sensaciones).',
    };
  }

  return { valid: true };
}

export const BOT_ROSTER: BotParticipant[] = [
  { id: 'bot-saffron', name: 'Azafrán', color: '#E07A5F', avatarEmoji: '🦊' },
  { id: 'bot-indigo', name: 'Índigo', color: '#3D5A80', avatarEmoji: '🦉' },
  { id: 'bot-clover', name: 'Trébol', color: '#2A9D8F', avatarEmoji: '🐸' },
  { id: 'bot-marigold', name: 'Caléndula', color: '#E9C46A', avatarEmoji: '🐝' },
];

interface HueClueBank {
  hueMin: number;
  hueMax: number;
  light: { one: string[]; two: string[] };
  mid: { one: string[]; two: string[] };
  dark: { one: string[]; two: string[] };
}

const BOT_CLUE_BANKS: HueClueBank[] = [
  {
    hueMin: 0,
    hueMax: 35,
    light: { one: ['Flamenco', 'Sorbete', 'Rubor'], two: ['Algodón dulce', 'Pétalo suave'] },
    mid: { one: ['Amapola', 'Tomate', 'Hibisco'], two: ['Fresa madura', 'Camión bomberos'] },
    dark: { one: ['Vino', 'Caoba', 'Cereza'], two: ['Vino tinto', 'Cortina teatro'] },
  },
  {
    hueMin: 35,
    hueMax: 70,
    light: { one: ['Durazno', 'Albaricoque', 'Melón'], two: ['Arena tibia', 'Crema vainilla'] },
    mid: { one: ['Mandarina', 'Calabaza', 'Zanahoria'], two: ['Hoja otoñal', 'Cono vial'] },
    dark: { one: ['Canela', 'Expreso', 'Castaña'], two: ['Grano cacao', 'Madera nogal'] },
  },
  {
    hueMin: 70,
    hueMax: 118,
    light: { one: ['Mantequilla', 'Champán', 'Narciso'], two: ['Crema limón', 'Sol matinal'] },
    mid: { one: ['Girasol', 'Mostaza', 'Miel'], two: ['Plátano maduro', 'Autobús escolar'] },
    dark: { one: ['Aceituna', 'Musgo', 'Bronce'], two: ['Latón antiguo', 'Suelo bosque'] },
  },
  {
    hueMin: 118,
    hueMax: 170,
    light: { one: ['Pistacho', 'Menta', 'Melaza'], two: ['Brote tierno', 'Salvia fresca'] },
    mid: { one: ['Trébol', 'Aguacate', 'Esmeralda'], two: ['Cancha tenis', 'Cáscara lima'] },
    dark: { one: ['Pino', 'Ciprés', 'Selva'], two: ['Selva profunda', 'Hoja pino'] },
  },
  {
    hueMin: 170,
    hueMax: 225,
    light: { one: ['Glaciar', 'Espuma', 'Témpano'], two: ['Toalla spa', 'Laguna clara'] },
    mid: { one: ['Laguna', 'Piscina', 'Arrecife'], two: ['Mar Caribe', 'Pavo real'] },
    dark: { one: ['Abismo', 'Fiordo', 'Petróleo'], two: ['Océano profundo', 'Mar tormentoso'] },
  },
  {
    hueMin: 225,
    hueMax: 275,
    light: { one: ['Escarcha', 'Nube', 'Brisa'], two: ['Cielo despejado', 'Manta bebé'] },
    mid: { one: ['Mezclilla', 'Zafiro', 'Cobalto'], two: ['Ola marina', 'Tarta arándanos'] },
    dark: { one: ['Medianoche', 'Cosmos', 'Tinta'], two: ['Cielo nocturno', 'Tinta pluma'] },
  },
  {
    hueMin: 275,
    hueMax: 325,
    light: { one: ['Lavanda', 'Glicina', 'Malvavisco'], two: ['Flor jacaranda', 'Ciruela dulce'] },
    mid: { one: ['Orquídea', 'Amatista', 'Uva'], two: ['Refresco uva', 'Manto real'] },
    dark: { one: ['Berenjena', 'Ciruela', 'Mora'], two: ['Higo maduro', 'Zarzamora silvestre'] },
  },
  {
    hueMin: 325,
    hueMax: 361,
    light: { one: ['Cerezo', 'Peonía', 'Macaron'], two: ['Flor cerezo', 'Chicle fresa'] },
    mid: { one: ['Frambuesa', 'Pitahaya', 'Buganvilla'], two: ['Mermelada bayas', 'Azalea viva'] },
    dark: { one: ['Arándano', 'Remolacha', 'Granate'], two: ['Semilla granada', 'Vino especiado'] },
  },
];

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function generateBotClues(cellId: string): { cue1: string; cue2: string } {
  const cell = getCellById(cellId);
  if (!cell) return { cue1: 'Prisma', cue2: 'Luz cálida' };

  const bank =
    BOT_CLUE_BANKS.find((b) => cell.hueDeg >= b.hueMin && cell.hueDeg < b.hueMax) ??
    BOT_CLUE_BANKS[0];

  const tier =
    cell.lightness > 0.72 ? bank.light : cell.lightness < 0.48 ? bank.dark : bank.mid;

  return {
    cue1: pickRandom(tier.one),
    cue2: pickRandom(tier.two),
  };
}

/**
 * Genera una jugada realista y divertida de un bot cerca del color secreto:
 * - Ronda 1: dispersión más amplia (radio 1..4)
 * - Ronda 2: afinando el tiro (radio 0..2)
 */
export function generateBotGuess(
  targetCellId: string,
  round: 1 | 2,
  occupiedIds: Set<string>
): string {
  const target = coordsFromCellId(targetCellId);
  if (!target) return 'H15';

  const maxSpread = round === 1 ? 4 : 2;
  for (let attempt = 0; attempt < 30; attempt++) {
    const dr = Math.round((Math.random() * 2 - 1) * maxSpread);
    const dc = Math.round((Math.random() * 2 - 1) * maxSpread);
    const r = Math.max(0, Math.min(BOARD_ROWS - 1, target.row + dr));
    const c = Math.max(0, Math.min(BOARD_COLS - 1, target.col + dc));
    const candidate = COLOR_BOARD[r][c].id;
    if (!occupiedIds.has(candidate)) {
      return candidate;
    }
  }

  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      if (!occupiedIds.has(COLOR_BOARD[r][c].id)) {
        return COLOR_BOARD[r][c].id;
      }
    }
  }
  return 'A1';
}
