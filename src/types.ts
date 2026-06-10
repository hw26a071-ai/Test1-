export type GamePhase = 'title' | 'setup' | 'userGuess' | 'aiGuess' | 'userReveal' | 'aiReveal' | 'gameOver';

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface HandData {
  id: string; // 'left' or 'right' depending on screen x coordinate
  isUp: boolean;
  thumbHeight: number; // calculated scale-invariant extension
  x: number; // center x
  y: number; // center y
}

export interface RoundLog {
  id: string;
  turn: 'player' | 'ai';
  caller: string;
  guess: number;
  playerRaised: number;
  aiRaised: number;
  totalRaised: number;
  isHit: boolean;
  playerHandsLeft: number;
  aiHandsLeft: number;
}
