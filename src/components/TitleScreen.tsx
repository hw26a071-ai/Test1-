import { Hand, Play, Camera, Cpu, ArrowRight, Sparkles, HelpCircle, Keyboard, Sliders } from 'lucide-react';
import { Difficulty } from '../types';

interface TitleScreenProps {
  difficulty: Difficulty;
  setDifficulty: (dif: Difficulty) => void;
  onStartGame: () => void;
}

export default function TitleScreen({ difficulty, setDifficulty, onStartGame }: TitleScreenProps) {
  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center gap-8 py-4 animate-fadeIn">
      
      {/* Visual Identity Hero */}
      <div className="text-center flex flex-col items-center gap-3 mt-6">
        <div className="relative">
          {/* Cybernetic glowing hand visual */}
          <div className="w-20 h-20 bg-cyan-500/10 border-2 border-cyan-500/30 rounded-full flex items-center justify-center text-glow-cyan animate-pulse">
            <Hand className="w-10 h-10 text-cyan-400 rotate-12" />
          </div>
          <div className="absolute -top-1 -right-1 bg-emerald-500 text-zinc-950 font-bold px-2 py-0.5 rounded text-[9px] uppercase tracking-wide">
            SDK V2.0
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <h1 className="text-3xl md:text-5xl font-display font-extrabold text-white tracking-widest text-glow-cyan">
            いっせーのーで！
          </h1>
          <span className="text-xl md:text-2xl font-display font-bold text-cyan-400 tracking-wider">
            指スマ AIカメラバトル
          </span>
        </div>
        <p className="text-xs md:text-sm text-zinc-400 max-w-xl leading-relaxed mt-2">
          MacのWebカメラを活用した、自動関節追跡AIと「いっせーのーで！」（指スマ）で対決するゲームです。
          AIとの高度な心理戦に挑み、先に両手を勝ち抜けさせましょう！
        </p>
      </div>

      {/* Quick Play Guide Columns (Usability / Tutorial) */}
      <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-4 border-y border-slate-900 py-6 my-2 bg-slate-950/20 px-4 rounded-3xl">
        <div className="flex flex-col items-center text-center p-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-3">
            <Camera className="w-5 h-5 text-cyan-400" />
          </div>
          <h3 className="text-xs font-bold text-white mb-1">1. カメラの準備</h3>
          <p className="text-[11px] text-zinc-400 leading-normal max-w-xs">
            Webカメラが起動したら、両手を前に出し親指以外の4本の指を握ります (拳の形を維持)。
          </p>
        </div>

        <div className="flex flex-col items-center text-center p-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-3">
            <Sparkles className="w-5 h-5 text-cyan-400" />
          </div>
          <h3 className="text-xs font-bold text-white mb-1">2. 立つ引くを検知</h3>
          <p className="text-[11px] text-zinc-400 leading-normal max-w-xs">
            カウントダウン「いっせーのーで…」の瞬間に、親指を立てる(起立)か、寝かせるか選択します。
          </p>
        </div>

        <div className="flex flex-col items-center text-center p-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-3">
            <Cpu className="w-5 h-5 text-cyan-400" />
          </div>
          <h3 className="text-xs font-bold text-white mb-1">3. AIとの心理戦</h3>
          <p className="text-[11px] text-zinc-400 leading-normal max-w-xs">
            お互いの合計親指数を正しくコールした者が勝利！片手ずつゲームから除外され、両手無くなれば優勝！
          </p>
        </div>
      </div>

      {/* Target Setup Configurations Block */}
      <div className="w-full max-w-lg p-6 rounded-2xl border border-slate-900 bg-slate-950/40 grid grid-cols-1 gap-6">
        
        {/* Difficulty Selection Column */}
        <div className="flex flex-col gap-3">
          <label className="text-xs font-bold text-zinc-300 flex items-center gap-1.5 justify-center">
            <Cpu className="w-4 h-4 text-cyan-400" />
            AI難易度（対戦心理AIエンジン）
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['easy', 'normal', 'hard'] as Difficulty[]).map((dif) => (
              <button
                key={dif}
                onClick={() => setDifficulty(dif)}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition capitalize ${
                  difficulty === dif
                    ? 'bg-cyan-500 text-zinc-950 shadow-md shadow-cyan-500/10'
                    : 'bg-slate-900 text-zinc-400 hover:text-white border border-slate-800'
                }`}
              >
                {dif === 'easy' ? '初級 (EASY)' : dif === 'normal' ? '中級 (NORMAL)' : '上級 (HARD / 予測AI)'}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-zinc-500 text-center leading-relaxed">
            {difficulty === 'easy' && 'AIは完全にランダムで行動します。ルールを覚えるのに最適！'}
            {difficulty === 'normal' && 'AIは確率分布に沿った最もスマートな行動を好みます。適度な手応え！'}
            {difficulty === 'hard' && 'AIがあなたの指を動かす癖、コールの偏りを学習して対策してきます。'}
          </p>
        </div>

        {/* Play Action Trigger */}
        <div className="flex flex-col gap-2 mt-2">
          <button
            onClick={onStartGame}
            className="w-full py-3.5 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-sm tracking-widest rounded-xl transition duration-200 flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/10 animate-pulse select-none"
          >
            対戦ゲームを開始する
            <ArrowRight className="w-4 h-4" />
          </button>
          
          <div className="flex items-center justify-center gap-4 text-[11px] text-zinc-500 mt-2">
            <span className="flex items-center gap-1">
              <Camera className="w-3.5 h-3.5" />
              Macカメラ自動検出
            </span>
            <span className="flex items-center gap-1">
              <Keyboard className="w-3.5 h-3.5" />
              キーボード入力対応
            </span>
          </div>
        </div>

      </div>

      {/* Bottom Footer Credit Label */}
      <div className="text-[10px] text-zinc-600 font-mono tracking-wider">
        SYSTEM VER: WEB-TRACKING-AI-ENGINE v2.6
      </div>

    </div>
  );
}
