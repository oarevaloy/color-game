export type GamePhase =
  | 'setup'
  | 'cue1'
  | 'guess1'
  | 'cue2'
  | 'guess2'
  | 'reveal'
  | 'gameover';

export type TurnMode = 'sequential' | 'simultaneous';

export interface PlayerMarker {
  playerId: string;
  cellId: string;
  round: 1 | 2;
  placedAt: number;
}

export interface BotParticipant {
  id: string;
  name: string;
  color: string;
  avatarEmoji: string;
}

export interface RoundScoreSummary {
  turnNumber: number;
  cueGiverId: string;
  targetCellId: string;
  cue1: string;
  cue2: string;
  pointsAwarded: Record<string, number>;
  exactHits: string[];
  frameHits: string[];
  outerHits: string[];
}

export interface GameSettings {
  roundsPerPlayer: number; // 1, 2, or 3 full cycles where everyone is Cue Giver
  turnMode: TurnMode; // classic sequential (turn-based) vs simultaneous
}

export interface MatchState {
  phase: GamePhase;
  settings: GameSettings;
  bots: BotParticipant[];
  /** Ordered list of player IDs participating in this match */
  playerOrder: string[];
  /** 0-based index into totalTurns */
  turnIndex: number;
  totalTurns: number;
  /** Current Cue Giver's player ID */
  cueGiverId: string;
  /** 4 candidate cell IDs dealt to the Cue Giver */
  cardChoices: string[];
  /** Selected secret target cell ID (only displayed to Cue Giver until reveal) */
  targetCellId: string | null;
  /** First clue (1 word) */
  cue1: string;
  /** Second clue (up to 2 words, optional) */
  cue2: string;
  /** Ordered guesser queue for current guessing phase (clockwise in guess1, reverse in guess2) */
  guessQueue: string[];
  /** Index in guessQueue for sequential mode */
  activeGuesserIndex: number;
  /** All markers placed during the current turn */
  markers: PlayerMarker[];
  /** Cumulative scores by player ID */
  scores: Record<string, number>;
  /** Exact-hit counter for end-of-game awards */
  exactHitCounts: Record<string, number>;
  /** Total points earned as Cue Giver for end-of-game awards */
  cueGiverPoints: Record<string, number>;
  /** Latest round breakdown */
  lastSummary: RoundScoreSummary | null;
  /** Previously used target cell IDs to avoid repeats */
  usedTargets: string[];
}

export interface UnifiedPlayer {
  id: string;
  name: string;
  color: string;
  photo?: string;
  avatarEmoji?: string;
  isBot: boolean;
  isMe: boolean;
  isHost: boolean;
  isOnline: boolean;
}

export const INITIAL_MATCH_STATE: MatchState = {
  phase: 'setup',
  settings: {
    roundsPerPlayer: 2,
    turnMode: 'sequential',
  },
  bots: [],
  playerOrder: [],
  turnIndex: 0,
  totalTurns: 0,
  cueGiverId: '',
  cardChoices: [],
  targetCellId: null,
  cue1: '',
  cue2: '',
  guessQueue: [],
  activeGuesserIndex: 0,
  markers: [],
  scores: {},
  exactHitCounts: {},
  cueGiverPoints: {},
  lastSummary: null,
  usedTargets: [],
};
