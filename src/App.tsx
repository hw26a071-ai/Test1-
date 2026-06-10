/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import TitleScreen from './components/TitleScreen';
import GameBoard from './components/GameBoard';
import { Difficulty } from './types';

export default function App() {
  const [screen, setScreen] = useState<'title' | 'game'>('title');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');

  return (
    <div className="min-h-screen bg-zinc-950 font-sans text-slate-100 flex flex-col justify-between overflow-x-hidden relative grid-bg">
      {/* Dynamic Cyber Light Beams Background */}
      <div className="absolute top-0 left-1/4 w-[300px] h-[300px] rounded-full bg-cyan-500/5 blur-[120px] pointer-events-none z-0" />
      <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] rounded-full bg-indigo-500/5 blur-[150px] pointer-events-none z-0" />

      {/* Main Content Area */}
      <main className="flex-1 w-full flex items-center justify-center p-4 md:p-6 z-10">
        <div className="w-full max-w-6xl">
          {screen === 'title' ? (
            <TitleScreen
              difficulty={difficulty}
              setDifficulty={setDifficulty}
              onStartGame={() => setScreen('game')}
            />
          ) : (
            <GameBoard
              difficulty={difficulty}
              setDifficulty={setDifficulty}
              onResetToTitle={() => setScreen('title')}
            />
          )}
        </div>
      </main>

      {/* Shared Footer Bar */}
      <footer className="w-full border-t border-slate-900 bg-slate-950/60 py-3 text-center text-[10px] text-zinc-500 z-10">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>&copy; 2026 指スマ AIカメラバトル. All Rights Reserved.</span>
          <span className="text-zinc-600 font-mono">
            Powered by MediaPipe Hands Detection &amp; Cognitive Decision AI
          </span>
        </div>
      </footer>
    </div>
  );
}

