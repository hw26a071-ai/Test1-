import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Play, RotateCcw, Volume2, VolumeX, Swords, Award, History, ChevronRight, User, Cpu, ThumbsUp, Activity } from 'lucide-react';
import { GamePhase, Difficulty, HandData, RoundLog } from '../types';
import HandTracker from './HandTracker';

interface GameBoardProps {
  difficulty: Difficulty;
  setDifficulty: (dif: Difficulty) => void;
  onResetToTitle: () => void;
}

// Simple Web Audio API Synth wrapper to keep it 100% serverless & real
class GameAudio {
  private ctx: AudioContext | null = null;
  public enabled: boolean = true;

  constructor() {
    // Lazy initialize so it doesn't fail on first import
  }

  private initCtx() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }

  playTick() {
    if (!this.enabled) return;
    this.initCtx();
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.connect(gain);
    gain.connect(this.ctx!.destination);

    osc.frequency.setValueAtTime(600, this.ctx!.currentTime);
    gain.gain.setValueAtTime(0.1, this.ctx!.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx!.currentTime + 0.1);

    osc.start();
    osc.stop(this.ctx!.currentTime + 0.15);
  }

  playReveal(num: number) {
    if (!this.enabled) return;
    this.initCtx();
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.connect(gain);
    gain.connect(this.ctx!.destination);

    // Call size dictates frequency
    osc.frequency.setValueAtTime(800 + (num * 100), this.ctx!.currentTime);
    gain.gain.setValueAtTime(0.2, this.ctx!.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx!.currentTime + 0.35);

    osc.start();
    osc.stop(this.ctx!.currentTime + 0.35);
  }

  playSuccess() {
    if (!this.enabled) return;
    this.initCtx();
    
    // Quick celebratory arpeggio
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.frequency.setValueAtTime(freq, this.ctx!.currentTime + start);
      gain.gain.setValueAtTime(0.15, this.ctx!.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx!.currentTime + start + duration);
      osc.start(this.ctx!.currentTime + start);
      osc.stop(this.ctx!.currentTime + start + duration);
    };

    playTone(523.25, 0, 0.15); // C5
    playTone(659.25, 0.08, 0.15); // E5
    playTone(783.99, 0.16, 0.15); // G5
    playTone(1046.50, 0.24, 0.4); // C6
  }

  playFail() {
    if (!this.enabled) return;
    this.initCtx();
    
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.connect(gain);
    gain.connect(this.ctx!.destination);

    // Sad declining tone
    osc.frequency.setValueAtTime(220, this.ctx!.currentTime);
    osc.frequency.linearRampToValueAtTime(140, this.ctx!.currentTime + 0.4);
    
    gain.gain.setValueAtTime(0.2, this.ctx!.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx!.currentTime + 0.4);

    osc.start();
    osc.stop(this.ctx!.currentTime + 0.45);
  }
}

export default function GameBoard({ difficulty, setDifficulty, onResetToTitle }: GameBoardProps) {
  const [playerHandsActive, setPlayerHandsActive] = useState<number>(2); // Starts with 2 hands
  const [aiHandsActive, setAiHandsActive] = useState<number>(2);

  const [phase, setPhase] = useState<GamePhase>('setup');
  const [currentTurn, setCurrentTurn] = useState<'player' | 'ai'>('player');

  // Input states
  const [userPrediction, setUserPrediction] = useState<number>(0);
  const [aiPrediction, setAiPrediction] = useState<number>(0);

  // Locked states during evaluation
  const [lockedUserThumbs, setLockedUserThumbs] = useState<number>(0);
  const [lockedAIThumbs, setLockedAIThumbs] = useState<number>(0);

  // Track calibration & sensitivity
  const [sensitivity, setSensitivity] = useState<number>(0.18);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(true);
  const [manualThumbsUp, setManualThumbsUp] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  const [logs, setLogs] = useState<RoundLog[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [countdownText, setCountdownText] = useState<string>('');
  const [aiMessage, setAiMessage] = useState<string>('勝負だ！親指の準備をしてくれ。');
  
  // Real-time camera hand data tracker
  const [realtimeHands, setRealtimeHands] = useState<HandData[]>([]);

  const synth = useMemo(() => new GameAudio(), []);

  // Sync sound settings
  useEffect(() => {
    synth.enabled = soundEnabled;
  }, [soundEnabled, synth]);

  // Compute how many active hands the player has active based on their score
  // First to reach 0 active hands wins.
  const maxAvailablePlayerThumbs = playerHandsActive;
  const maxAvailableAIThumbs = aiHandsActive;
  const grandTotalActiveHands = playerHandsActive + aiHandsActive;

  // Real-time thumb tracker counts (capped by player's active hands)
  // For screen space: left id represents User's right hand, right id represents User's left hand.
  // Note: if game decrements user hand to 1, they only use 1 hand! We only count active thumbs up to active hand capacity.
  const activeDetectedThumbs = useMemo(() => {
    // If playerHandsActive is 0, they won, return 0.
    if (playerHandsActive === 0) return 0;
    
    // Sort hands to match current active counts
    // For example, if user is restricted to 1 active hand, we only count the highest priority hand.
    const ups = realtimeHands.filter(h => h.isUp);
    return Math.min(ups.length, playerHandsActive);
  }, [realtimeHands, playerHandsActive]);

  // Keep a mutable ref of the real-time active thumb count to bypass async closure limits
  const latestDetectedThumbsRef = useRef<number>(0);
  useEffect(() => {
    latestDetectedThumbsRef.current = activeDetectedThumbs;
  }, [activeDetectedThumbs]);

  // Set initial prediction capped constraints
  useEffect(() => {
    if (userPrediction > grandTotalActiveHands) {
      setUserPrediction(grandTotalActiveHands);
    }
  }, [playerHandsActive, aiHandsActive, userPrediction, grandTotalActiveHands]);

  const handleHandsDetected = useCallback((detected: HandData[]) => {
    setRealtimeHands(detected);
  }, []);

  // AI Cognitive system
  const generateAIChoices = useCallback((): { prediction: number; raised: number } => {
    // AI raises between 0 and its active hands
    let raised = 0;
    // Prediction between 0 and total active thumbs
    let prediction = 0;

    const possiblePlayerRaises = Array.from({ length: playerHandsActive + 1 }, (_, i) => i);

    // AI historical modeling of user behavior if difficulty is High
    let userAverageRaised = playerHandsActive / 2; // default guess half
    if (difficulty === 'hard' && logs.length > 0) {
      const playerTurnLogs = logs.filter(l => l.playerRaised !== undefined);
      if (playerTurnLogs.length > 0) {
        const sum = playerTurnLogs.reduce((acc, l) => acc + l.playerRaised, 0);
        userAverageRaised = sum / playerTurnLogs.length;
      }
    }

    if (difficulty === 'easy') {
      // Completely random choices for a relaxed gameplay
      raised = Math.floor(Math.random() * (aiHandsActive + 1));
      prediction = Math.floor(Math.random() * (grandTotalActiveHands + 1));
    } else if (difficulty === 'normal') {
      // Smart normal distribution raises
      const p = Math.random();
      if (aiHandsActive === 2) {
        raised = p < 0.25 ? 0 : p < 0.75 ? 1 : 2;
      } else if (aiHandsActive === 1) {
        raised = p < 0.5 ? 0 : 1;
      } else {
        raised = 0;
      }

      // Prediction center is expected value of both
      const expectedUser = Math.round(playerHandsActive / 2);
      prediction = Math.min(grandTotalActiveHands, Math.max(0, raised + expectedUser));
    } else {
      // Hard/Psychological mode! Attempt to counter or trick player
      // Choose raised thumbs dynamically
      const p = Math.random();
      if (aiHandsActive === 2) {
        raised = p < 0.2 ? 0 : p < 0.6 ? 1 : 2;
      } else if (aiHandsActive === 1) {
        raised = p < 0.4 ? 0 : 1;
      } else {
        raised = 0;
      }

      // Predict target based on historical patterns of the user
      const expectedUser = Math.round(userAverageRaised + (Math.random() * 0.8 - 0.4));
      prediction = Math.min(grandTotalActiveHands, Math.max(0, raised + expectedUser));
    }

    return { prediction, raised };
  }, [difficulty, aiHandsActive, playerHandsActive, grandTotalActiveHands, logs]);

  // Execute countdown sequence
  const startTurnSequence = async (turnOwner: 'player' | 'ai') => {
    setPhase(turnOwner === 'player' ? 'userGuess' : 'aiGuess');
    
    // 3 seconds visual/audio countdown
    setCountdownText('3');
    synth.playTick();
    await new Promise(r => setTimeout(r, 1000));
    
    setCountdownText('2');
    synth.playTick();
    await new Promise(r => setTimeout(r, 1000));
    
    setCountdownText('1');
    synth.playTick();
    await new Promise(r => setTimeout(r, 1000));

    // Get AI's hidden planning values
    const aiTarget = generateAIChoices();

    // Sound alert & start count
    synth.playTick();
    setCountdownText('いっせーのーで...');
    await new Promise(r => setTimeout(r, 1200));

    // Evaluation lock-in instance!
    // At this very instant, we lock the camera evaluation!
    // Since hands can fluctuate, we snapshot the state right as the player calls
    const playerSnapshot = latestDetectedThumbsRef.current;
    const aiSnapshot = aiTarget.raised;

    setLockedUserThumbs(playerSnapshot);
    setLockedAIThumbs(aiSnapshot);

    const matchPrediction = turnOwner === 'player' ? userPrediction : aiTarget.prediction;
    setAiPrediction(aiTarget.prediction);

    synth.playReveal(matchPrediction);
    setCountdownText(`${matchPrediction} !`);

    // Let the numbers flash
    await new Promise(r => setTimeout(r, 1500));

    // Evaluate total sum and compare predictions
    const finalSum = playerSnapshot + aiSnapshot;
    const isHit = finalSum === matchPrediction;

    // Apply score deduction
    if (isHit) {
      synth.playSuccess();
      if (turnOwner === 'player') {
        setPlayerHandsActive(prev => {
          const next = prev - 1;
          if (next === 0) setPhase('gameOver');
          return next;
        });
        setAiMessage('お見事！プレイヤーの予測が命中、片手が勝ち抜けました！');
      } else {
        setAiHandsActive(prev => {
          const next = prev - 1;
          if (next === 0) setPhase('gameOver');
          return next;
        });
        setAiMessage('AIの予測が命中！AIの片手が勝ち抜けました。');
      }
    } else {
      synth.playFail();
      if (turnOwner === 'player') {
        setAiMessage(`外れ！合計は ${finalSum} 枚でした（あなた: ${playerSnapshot}、AI: ${aiSnapshot}）`);
      } else {
        setAiMessage(`AIは外しました！合計は ${finalSum} 枚（あなた: ${playerSnapshot}、AI: ${aiSnapshot}）`);
      }
    }

    // Append history log
    const newLog: RoundLog = {
      id: Math.random().toString(36).substr(2, 9),
      turn: turnOwner,
      caller: turnOwner === 'player' ? 'Player' : 'AI',
      guess: matchPrediction,
      playerRaised: playerSnapshot,
      aiRaised: aiSnapshot,
      totalRaised: finalSum,
      isHit,
      playerHandsLeft: playerHandsActive - (turnOwner === 'player' && isHit ? 1 : 0),
      aiHandsLeft: aiHandsActive - (turnOwner === 'ai' && isHit ? 1 : 0),
    };

    setLogs(prev => [newLog, ...prev]);

    // Go to appropriate reveal phase if we have active hands left
    if (playerHandsActive - (turnOwner === 'player' && isHit ? 1 : 0) > 0 && 
        aiHandsActive - (turnOwner === 'ai' && isHit ? 1 : 0) > 0) {
      setPhase(turnOwner === 'player' ? 'userReveal' : 'aiReveal');
    } else {
      setPhase('gameOver');
    }
  };

  const handleUserCall = () => {
    if (phase !== 'setup' || currentTurn !== 'player') return;
    startTurnSequence('player');
  };

  const handleAIReceiveCall = () => {
    if (phase !== 'setup' || currentTurn !== 'ai') return;
    startTurnSequence('ai');
  };

  const advanceNextRound = () => {
    // Switch turn ownership
    const nextTurn = currentTurn === 'player' ? 'ai' : 'player';
    setCurrentTurn(nextTurn);
    setPhase('setup');
    setCountdownText('');
    setAiMessage(nextTurn === 'player' ? '次はあなたの番です！コールする数字を選んでください。' : '次はAIのターン。準備ができたらスタートボタンを押してください。');
  };

  const resetGame = () => {
    setPlayerHandsActive(2);
    setAiHandsActive(2);
    setPhase('setup');
    setCurrentTurn('player');
    setUserPrediction(0);
    setAiPrediction(0);
    setLockedUserThumbs(0);
    setLockedAIThumbs(0);
    setCountdownText('');
    setLogs([]);
    setAiMessage('勝負だ！親指の準備をしてくれ。');
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-2.5 animate-fadeIn p-1 md:p-3 text-slate-100">
      {/* Slim Game Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between border-b border-slate-900 pb-2 gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Swords className="w-4 h-4 text-cyan-400" />
            <h1 className="text-base font-display font-bold text-white tracking-wide">
              指スマ / いっせーのーで！ AIカメラ
            </h1>
          </div>
          <p className="text-[10px] text-zinc-500">
            難易度: <span className="text-cyan-400 font-semibold uppercase">{difficulty}</span>
          </p>
        </div>

        {/* Global Toolbar */}
        <div className="flex items-center gap-2 scale-90 origin-right">
          {/* Sound toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2 rounded-xl border border-slate-800 bg-slate-950/60 hover:text-white transition cursor-pointer"
            title={soundEnabled ? '音声を消音' : '音声を有効化'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-cyan-400" /> : <VolumeX className="w-3.5 h-3.5 text-zinc-500" />}
          </button>

          {/* Reset button */}
          <button
            onClick={resetGame}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-semibold text-zinc-300 flex items-center gap-1 transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            リセット
          </button>

          {/* Title button */}
          <button
            onClick={onResetToTitle}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-900 border border-slate-800 rounded-xl text-xs font-semibold text-zinc-400 transition cursor-pointer"
          >
            タイトルに戻る
          </button>
        </div>
      </div>

      {/* Main Grid: Arena VS Columns - 100% Scroll-free compliant structure */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left column (7/12) - Arena Dashboard + Camera Overlay */}
        <div className="lg:col-span-7 flex flex-col gap-2.5">
          
          {/* 1. Slim Combined Arena Dashboard (Extremely Compact Horizontal Bar to avoid scrolling) */}
          <div className="grid grid-cols-2 gap-2 bg-slate-950/60 p-2 rounded-xl border border-slate-900">
            {/* Player Side */}
            <div className="flex items-center gap-2 border-r border-slate-900 pr-2">
              <User className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-bold text-zinc-400 leading-none">あなた (Player)</div>
                <div className="flex items-center gap-1 mt-1">
                  {Array.from({ length: 2 }).map((_, idx) => (
                    <ThumbsUp
                      key={idx}
                      className={`w-3.5 h-3.5 transition-all ${
                        idx < playerHandsActive
                          ? 'text-cyan-400 fill-cyan-400/20 scale-100'
                          : 'text-zinc-700 opacity-20 rotate-180'
                      }`}
                    />
                  ))}
                  <span className="text-[9px] font-mono text-cyan-400/80 ml-1">({playerHandsActive}手)</span>
                </div>
              </div>
            </div>

            {/* AI Side */}
            <div className="flex items-center gap-2 pl-2">
              <Cpu className="w-4 h-4 text-amber-500 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-bold text-zinc-400 leading-none">AI ギガ・サム</div>
                <div className="flex items-center gap-1 mt-1">
                  {Array.from({ length: 2 }).map((_, idx) => (
                    <ThumbsUp
                      key={idx}
                      className={`w-3.5 h-3.5 transition-all ${
                        idx < aiHandsActive
                          ? 'text-amber-500 fill-amber-500/20 scale-100'
                          : 'text-zinc-700 opacity-20 rotate-180'
                      }`}
                    />
                  ))}
                  <span className="text-[9px] font-mono text-amber-500/80 ml-1">({aiHandsActive}手)</span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Compact Alert / Message Banner */}
          <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-900/60 flex flex-col items-center justify-center min-h-[50px] text-center">
            {countdownText ? (
              <div className="flex flex-col items-center justify-center leading-none">
                <span className="text-[9px] uppercase tracking-wider text-emerald-400 font-bold mb-0.5">
                  CALL OUT
                </span>
                <span className="text-xl font-display font-black text-white text-glow-cyan animate-pulse">
                  {countdownText}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 leading-tight px-2">
                <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse flex-shrink-0" />
                <p className="text-[11px] text-slate-200 font-medium">{aiMessage}</p>
              </div>
            )}
          </div>

          {/* 3. Camera with embedded HUD overlay controllers (Very space-saving) */}
          <HandTracker
            onHandsDetected={handleHandsDetected}
            sensitivity={sensitivity}
            setSensitivity={setSensitivity}
            isCameraActive={isCameraActive}
            setIsCameraActive={setIsCameraActive}
            manualThumbsUp={manualThumbsUp}
            setManualThumbsUp={setManualThumbsUp}
            overlayControls={
              <div className="flex gap-1.5 bg-slate-950/95 p-1.5 rounded-xl border border-slate-800 shadow-xl backdrop-blur-md animate-fadeIn select-none scale-90 origin-bottom-left">
                {/* SETUP & PLAYER TURN */}
                {phase === 'setup' && currentTurn === 'player' && (
                  <button
                    onClick={handleUserCall}
                    className="px-3.5 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-[10px] tracking-wider rounded-lg transition flex items-center gap-1 shadow-lg shadow-cyan-500/10 cursor-pointer active:scale-95"
                  >
                    <Play className="w-3 h-3 fill-current animate-pulse" />
                    いっせーのーで {userPrediction}！
                  </button>
                )}

                {/* SETUP & AI TURN */}
                {phase === 'setup' && currentTurn === 'ai' && (
                  <button
                    onClick={handleAIReceiveCall}
                    className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[10px] tracking-wider rounded-lg transition flex items-center gap-1 shadow-lg shadow-amber-500/10 cursor-pointer active:scale-95"
                  >
                    <Swords className="w-3 h-3" />
                    AIコール受信（スタート）
                  </button>
                )}

                {/* COUNTDOWN RUNNING */}
                {(phase === 'userGuess' || phase === 'aiGuess') && (
                  <div className="px-3.5 py-1.5 bg-slate-900 border border-slate-800 text-cyan-400 font-bold text-[10px] flex items-center gap-1.5 rounded-lg">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500"></span>
                    </span>
                    親指ポーズをキープ中...
                  </div>
                )}

                {/* REVEAL */}
                {(phase === 'userReveal' || phase === 'aiReveal') && (
                  <button
                    onClick={advanceNextRound}
                    className="px-3.5 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-[10px] tracking-wider rounded-lg transition flex items-center gap-1 cursor-pointer"
                  >
                    進む ➔
                  </button>
                )}

                {/* GAME OVER */}
                {phase === 'gameOver' && (
                  <button
                    onClick={resetGame}
                    className="px-3.5 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-[10px] tracking-wider rounded-lg transition flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    もう一度
                  </button>
                )}
              </div>
            }
          />

        </div>

        {/* Right column (5/12) - Slim Action Control & Battle History Logs */}
        <div className="lg:col-span-5 flex flex-col gap-2.5">
          
          {/* Action controller depending on Phase */}
          <div className="p-3 rounded-xl border border-slate-900 bg-slate-950/80 flex flex-col gap-2.5 shadow-xl">
            <h3 className="text-xs font-bold text-white border-b border-zinc-900 pb-1.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              アクションコントロール
            </h3>

            {/* PHASE: setup && Player's turn to guess */}
            {phase === 'setup' && currentTurn === 'player' && (
              <div className="flex flex-col gap-2">
                <div className="bg-cyan-500/5 border border-cyan-500/10 p-2 rounded-lg text-center leading-normal">
                  <span className="text-[11px] font-bold text-cyan-400">あなたのターンです！</span>
                  <p className="text-[9.5px] text-zinc-400 mt-0.5">
                    「いっせーのーで 〇！」とコールする数字を選択してください。
                  </p>
                  <p className="text-[9px] text-emerald-400 mt-1 font-semibold bg-emerald-500/5 py-0.5 px-1 rounded inline-block">
                    💡 カメラ左下のボタンを押すと、【3秒カウント】が始まります！
                  </p>
                </div>

                {/* Number selector buttons. Cap by real total of both play thumbs active */}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-zinc-400">コールの予想値 :</span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {Array.from({ length: grandTotalActiveHands + 1 }).map((_, val) => (
                      <button
                        key={val}
                        onClick={() => setUserPrediction(val)}
                        className={`py-1.5 rounded-lg text-xs font-mono font-bold transition duration-150 cursor-pointer ${
                          userPrediction === val
                            ? 'bg-cyan-500 text-zinc-950 shadow-md shadow-cyan-500/10'
                            : 'bg-slate-900 text-zinc-400 hover:text-white border border-slate-800'
                        }`}
                        title={`予想値 ${val}`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={handleUserCall}
                  className="w-full py-2 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-xs tracking-wider rounded-lg transition duration-150 flex items-center justify-center gap-1.5 select-none active:scale-95 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  いっせーのーで {userPrediction}！ (秒読み開始)
                </button>
              </div>
            )}

            {/* PHASE: setup && AI's turn to guess */}
            {phase === 'setup' && currentTurn === 'ai' && (
              <div className="flex flex-col gap-2">
                <div className="bg-amber-500/5 border border-amber-500/10 p-2 rounded-lg text-center leading-normal">
                  <span className="text-[11px] font-bold text-amber-500">AIのターン（待機中）</span>
                  <p className="text-[9.5px] text-zinc-400 mt-0.5 animate-pulse">
                    AIは心の中でコールを決めました。
                  </p>
                  <p className="text-[9px] text-emerald-400 mt-1 font-semibold bg-emerald-500/5 py-0.5 px-1 rounded inline-block">
                    💡 スタートボタンを押すと3秒のカウントが始まります。ポーズを決めて！
                  </p>
                </div>

                <div className="p-2 bg-slate-900/60 border border-slate-900 rounded-lg flex items-center justify-between text-xs">
                  <span className="text-zinc-500 text-[10px]">現在検知されている親指数 (リアルタイム):</span>
                  <span className="font-mono font-extrabold text-cyan-400 bg-slate-950 px-1.5 py-0.5 rounded text-xs">
                    {activeDetectedThumbs}
                  </span>
                </div>

                <button
                  onClick={handleAIReceiveCall}
                  className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs tracking-wider rounded-lg transition duration-150 flex items-center justify-center gap-1.5 select-none active:scale-95 cursor-pointer"
                >
                  <Swords className="w-3.5 h-3.5" />
                  AIコールをスタートする
                </button>
              </div>
            )}

            {/* PHASE: Running/Guessing count-up state */}
            {(phase === 'userGuess' || phase === 'aiGuess') && (
              <div className="flex flex-col items-center justify-center py-4 gap-2">
                <div className="w-8 h-8 border-3 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-[11px] text-zinc-400 animate-pulse">
                  親指の状態をカメラが解析しています...
                </span>
                <p className="text-[9px] text-zinc-500 text-center px-4 leading-normal">
                  カウントが終了するまで、親指の形を変えずにそのまま維持してください！
                </p>
              </div>
            )}

            {/* PHASE: Reveal results screen */}
            {(phase === 'userReveal' || phase === 'aiReveal') && (
              <div className="flex flex-col gap-2">
                <div className="text-center border-b border-slate-900 pb-1.5">
                  <span className="text-[10px] font-bold text-zinc-400">判定結果の発表</span>
                </div>

                {/* Score breakdown layout */}
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-1.5 rounded-lg bg-slate-900/50">
                     <span className="text-[9px] text-zinc-500">Player 親指</span>
                    <strong className="block text-lg font-mono text-cyan-400">{lockedUserThumbs}</strong>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-900/50">
                    <span className="text-[9px] text-zinc-500">AI 親指</span>
                    <strong className="block text-lg font-mono text-amber-500">{lockedAIThumbs}</strong>
                  </div>
                </div>

                <div className="p-2 rounded-lg bg-slate-950 border border-slate-900 text-center leading-tight">
                  <div className="text-[9px] text-zinc-500 font-semibold">合計立っている親指</div>
                  <div className="text-xl font-display font-extrabold text-white">
                    {lockedUserThumbs + lockedAIThumbs}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    {currentTurn === 'player' ? (
                      <>
                        あなたの予想: <span className="font-bold text-cyan-400 font-mono">{userPrediction}</span>
                        {lockedUserThumbs + lockedAIThumbs === userPrediction ? (
                          <span className="text-emerald-400 font-bold ml-1">HIT! 🎉</span>
                        ) : (
                          <span className="text-rose-400 font-medium ml-1">MISS</span>
                        )}
                      </>
                    ) : (
                      <>
                        AIの予想: <span className="font-bold text-amber-500 font-mono">{aiPrediction}</span>
                        {lockedUserThumbs + lockedAIThumbs === aiPrediction ? (
                          <span className="text-emerald-400 font-bold ml-1">HIT! 🎉</span>
                        ) : (
                          <span className="text-rose-400 font-medium ml-1">MISS</span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <button
                  onClick={advanceNextRound}
                  className="w-full py-2 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-xs tracking-widest rounded-lg transition duration-150 flex items-center justify-center gap-0.5 uppercase select-none active:scale-95 cursor-pointer"
                >
                  次のラウンドへ
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* PHASE: GAME OVER Screen */}
            {phase === 'gameOver' && (
              <div className="flex flex-col gap-2 text-center items-center py-1">
                <Award className={`w-8 h-8 ${playerHandsActive === 0 ? 'text-cyan-400 text-glow-cyan' : 'text-zinc-500'}`} />
                <div>
                  <h4 className="text-sm font-display font-bold text-white">
                    {playerHandsActive === 0 ? 'あなたの完全勝利！ 🏆' : 'AIの完全勝利... 🤖'}
                  </h4>
                  <p className="text-[10px] text-zinc-400 mt-0.5 px-4 leading-normal">
                    {playerHandsActive === 0 
                      ? '完璧にAIの予測を凌駕しました。' 
                      : 'AIがあなたの意思を読み取りました。リベンジしましょう！'}
                  </p>
                </div>

                <button
                  onClick={resetGame}
                  className="w-full mt-1 py-2 bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-xs tracking-wider rounded-lg transition flex items-center justify-center gap-1 uppercase cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 animate-spin-slow" />
                  もう一度遊ぶ
                </button>
              </div>
            )}
          </div>

          {/* Round History list */}
          <div className="border border-slate-900 rounded-xl bg-slate-950/40 p-3 flex flex-col gap-2">
            <h4 className="text-[10.5px] font-bold text-zinc-300 flex items-center gap-1.5 pb-0.5 border-b border-slate-900">
              <History className="w-3.5 h-3.5 text-cyan-400" />
              対戦成績・バトル履歴 ({logs.length})
            </h4>

            <div className="overflow-y-auto max-h-[110px] min-h-[90px] pr-1 flex flex-col gap-1.5 scrollbar-thin">
              {logs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-3">
                  <span className="text-[10px] text-zinc-600 font-bold">履歴はありません</span>
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className={`p-2 rounded-lg text-[11px] border flex flex-col gap-0.5 transition-all ${
                      log.isHit
                        ? 'bg-emerald-900/10 border-emerald-900/20'
                        : 'bg-slate-900/30 border-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className={`flex items-center gap-1 ${log.turn === 'player' ? 'text-cyan-400' : 'text-amber-500'}`}>
                        {log.turn === 'player' ? <User className="w-2.5 h-2.5" /> : <Cpu className="w-2.5 h-2.5" />}
                        {log.caller} コール: {log.guess}
                      </span>
                      <span className={`text-[9px] uppercase font-bold px-1 rounded ${
                        log.isHit 
                          ? 'bg-emerald-500/10 text-emerald-400' 
                          : 'bg-zinc-800 text-zinc-400'
                      }`}>
                        {log.isHit ? 'HIT-抜け!' : 'MISS'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono">
                      <span>プレーヤー: {log.playerRaised}f / AI: {log.aiRaised}f</span>
                      <span className="font-bold">合計: {log.totalRaised}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
