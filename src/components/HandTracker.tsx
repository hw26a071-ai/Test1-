import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, Video, AlertCircle, Sparkles, Sliders, Keyboard } from 'lucide-react';
import { HandData } from '../types';

interface HandTrackerProps {
  onHandsDetected: (hands: HandData[]) => void;
  sensitivity: number;
  setSensitivity: (val: number) => void;
  isCameraActive: boolean;
  setIsCameraActive: (active: boolean) => void;
  manualThumbsUp: { left: boolean; right: boolean };
  setManualThumbsUp: React.Dispatch<React.SetStateAction<{ left: boolean; right: boolean }>>;
  overlayControls?: React.ReactNode;
}

export default function HandTracker({
  onHandsDetected,
  sensitivity,
  setSensitivity,
  isCameraActive,
  setIsCameraActive,
  manualThumbsUp,
  setManualThumbsUp,
  overlayControls,
}: HandTrackerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  const [sdkLoading, setSdkLoading] = useState<boolean>(true);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [cameraPermissionError, setCameraPermissionError] = useState<boolean>(false);
  const [isTracking, setIsTracking] = useState<boolean>(false);
  const [detectedCountSnapshot, setDetectedCountSnapshot] = useState<number>(0);
  
  // Track fallback keyboard notice
  const [keyboardMode, setKeyboardMode] = useState<boolean>(false);

  // Initialize and load MediaPipe scripts from CDN
  useEffect(() => {
    let checkInterval: NodeJS.Timeout;
    let attempts = 0;

    const checkSDK = () => {
      attempts++;
      if (typeof window !== 'undefined' && (window as any).Hands && (window as any).Camera) {
        setSdkLoading(false);
        setSdkError(null);
        clearInterval(checkInterval);
      } else if (attempts > 15) {
        setSdkLoading(false);
        setSdkError('MediaPipe SDK のダウンロードがタイムアウトしました。キーボード操作でお楽しみいただけます。');
        setKeyboardMode(true);
        clearInterval(checkInterval);
      }
    };

    // Begin check
    checkInterval = setInterval(checkSDK, 600);
    checkSDK();

    return () => clearInterval(checkInterval);
  }, []);

  // Set up Keyboard capture for manual mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Keys to toggle left/right thumb
      if (e.key === 'a' || e.key === 'A' || e.key === 'Shift') {
        setManualThumbsUp(prev => ({ ...prev, left: !prev.left }));
      }
      if (e.key === 'l' || e.key === 'L' || e.key === ' ') {
        setManualThumbsUp(prev => ({ ...prev, right: !prev.right }));
        // Prevent default spacebar scrolling
        if (e.key === ' ') e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setManualThumbsUp]);

  // Handle MediaPipe hands recognition setup
  useEffect(() => {
    if (sdkLoading || sdkError || !isCameraActive) {
      setIsTracking(false);
      return;
    }

    const videoElement = videoRef.current;
    const canvasElement = canvasRef.current;
    if (!videoElement || !canvasElement) return;

    const ctx = canvasElement.getContext('2d');
    if (!ctx) return;

    let cameraInstance: any = null;
    let active = true;

    // Trigger onHandsDetected with manual options if camera setup fails/stops
    const reportFallback = () => {
      if (!isCameraActive || keyboardMode) {
        const fallbackHands: HandData[] = [];
        // Construct Left hand representation
        fallbackHands.push({
          id: 'left',
          isUp: manualThumbsUp.left,
          thumbHeight: manualThumbsUp.left ? 0.35 : 0.05,
          x: 0.3,
          y: 0.5,
        });
        // Construct Right hand representation
        fallbackHands.push({
          id: 'right',
          isUp: manualThumbsUp.right,
          thumbHeight: manualThumbsUp.right ? 0.35 : 0.05,
          x: 0.7,
          y: 0.5,
        });
        onHandsDetected(fallbackHands);
      }
    };

    const onResults = (results: any) => {
      if (!active) return;
      
      const width = canvasElement.width;
      const height = canvasElement.height;
      
      // Clear canvas
      ctx.clearRect(0, 0, width, height);

      // Draw original video frame inverted for mirror view
      ctx.save();
      ctx.scale(-1, 1);
      ctx.translate(-width, 0);
      ctx.drawImage(results.image, 0, 0, width, height);
      ctx.restore();

      const parsedHands: HandData[] = [];
      const multiHandLandmarks = results.multiHandLandmarks || [];
      const multiHandedness = results.multiHandedness || [];

      setDetectedCountSnapshot(multiHandLandmarks.length);

      if (multiHandLandmarks.length > 0) {
        setIsTracking(true);

        multiHandLandmarks.forEach((landmarks: any[], index: number) => {
          // Identify basic points
          const wrist = landmarks[0];
          const thumbTip = landmarks[4];
          const thumbIP = landmarks[3];
          const thumbMCP = landmarks[2];
          
          // Knuckles/fingers
          const indexKnuckle = landmarks[5];
          const middleKnuckle = landmarks[9];

          // Normalized dimension helper (scale invariant)
          const handScale = Math.hypot(middleKnuckle.x - wrist.x, middleKnuckle.y - wrist.y) || 0.1;
          
          // Calculate Thumb vertical extension
          // Since camera is mirrored, thumb height is relative difference:
          // Smaller Y means physically higher in safety range
          const thumbHeight = (thumbMCP.y - thumbTip.y) / handScale;
          const isUp = thumbHeight > sensitivity;

          // Determine hand side on screen. Because camera frame is mirrored (drawn left-right reversed),
          // landmarks[0].x which is smaller (closer to left of screen) represents the visual "Left" side.
          // Note: MediaPipe returns normalized coordinates (0 to 1). Small X is physically on the left screen side.
          const xPos = 1 - wrist.x; // Mirror corrected screen coord
          const handScreenId = xPos < 0.5 ? 'left' : 'right';

          parsedHands.push({
            id: handScreenId,
            isUp,
            thumbHeight,
            x: xPos,
            y: wrist.y,
          });

          // Draw skeleton on canvas
          ctx.save();
          // Transform coordinates to match the mirror video
          const transformCoords = (pt: any) => {
            return {
              x: (1 - pt.x) * width,
              y: pt.y * height
            };
          };

          // Draw hand connections
          ctx.strokeStyle = '#06b6d4'; // Cyan tracking line
          ctx.lineWidth = 3;
          ctx.beginPath();
          
          // Draw palm base and fingers
          // 0 -> 1 -> 2 -> 3 -> 4 (Thumb)
          const pWrist = transformCoords(wrist);
          ctx.moveTo(pWrist.x, pWrist.y);
          
          const chain = [1, 2, 3, 4];
          chain.forEach(idx => {
            const p = transformCoords(landmarks[idx]);
            ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();

          // Connect knuckles
          ctx.beginPath();
          const knuckles = [5, 9, 13, 17, 0];
          const startK = transformCoords(landmarks[5]);
          ctx.moveTo(startK.x, startK.y);
          knuckles.forEach(idx => {
            const p = transformCoords(landmarks[idx]);
            ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();

          // Draw individual fingers skeletal connection
          const fingerChains = [
            [5, 6, 7, 8],    // Index
            [9, 10, 11, 12], // Middle
            [13, 14, 15, 16], // Ring
            [17, 18, 19, 20]  // Pinky
          ];
          fingerChains.forEach(fChain => {
            ctx.beginPath();
            const startPt = transformCoords(landmarks[fChain[0]]);
            ctx.moveTo(startPt.x, startPt.y);
            fChain.slice(1).forEach(idx => {
              const p = transformCoords(landmarks[idx]);
              ctx.lineTo(p.x, p.y);
            });
            ctx.stroke();
          });

          // Draw knuckles and dots
          landmarks.forEach((pt, idx) => {
            const p = transformCoords(pt);
            ctx.beginPath();
            ctx.arc(p.x, p.y, idx === 4 ? 8 : 4, 0, 2 * Math.PI);
            ctx.fillStyle = idx === 4 
              ? (isUp ? '#10b981' : '#f43f5e') // Green/Coral for Thumb Tip 
              : '#06b6d4'; // Cyan
            ctx.fill();
            
            // Outer ring for thumb tip
            if (idx === 4) {
              ctx.beginPath();
              ctx.arc(p.x, p.y, isUp ? 14 : 10, 0, 2 * Math.PI);
              ctx.strokeStyle = isUp ? '#10b981' : '#f43f5e';
              ctx.lineWidth = 2;
              ctx.stroke();
            }
          });

          // Display visual label over the thumb
          const pThumb = transformCoords(thumbTip);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(pThumb.x - 45, pThumb.y - 45, 90, 24);
          ctx.strokeStyle = isUp ? '#10b981' : '#f43f5e';
          ctx.strokeRect(pThumb.x - 45, pThumb.y - 45, 90, 24);
          
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            `${handScreenId === 'left' ? '右手' : '左手'}: ${isUp ? '親指 UP 👍' : '親指 DOWN 👎'}`, 
            pThumb.x, 
            pThumb.y - 29
          );

          ctx.restore();
        });

        // Trigger dynamic callback to communicate states to Game Engine
        onHandsDetected(parsedHands);
      } else {
        setIsTracking(false);
        // Fallback or empty handle
        onHandsDetected([]);
      }
    };

    try {
      // Cast safely to window variables loaded from CDN
      const HandsCls = (window as any).Hands;
      const CameraCls = (window as any).Camera;

      if (!HandsCls || !CameraCls) {
        setSdkError('CDNスクリプトの準備が整っていません。ロード中です。');
        return;
      }

      const hands = new HandsCls({
        locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
      });

      hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.6
      });

      hands.onResults(onResults);

      cameraInstance = new CameraCls(videoElement, {
        onFrame: async () => {
          if (active && videoElement.readyState >= 2) {
            await hands.send({ image: videoElement });
          }
        },
        width: 640,
        height: 480
      });

      cameraInstance.start()
        .then(() => {
          setCameraPermissionError(false);
        })
        .catch((err: any) => {
          console.warn("Camera init fail:", err);
          setCameraPermissionError(true);
          setIsCameraActive(false);
        });

    } catch (err: any) {
      console.error("Hands error:", err);
      setSdkError('カメラの初期化中にエラーが発生しました。キーボード操作に切り替えます。');
      setKeyboardMode(true);
      setIsCameraActive(false);
    }

    return () => {
      active = false;
      if (cameraInstance) {
        try {
          cameraInstance.stop();
        } catch (e) {}
      }
    };
  }, [sdkLoading, sdkError, isCameraActive, sensitivity, onHandsDetected, keyboardMode, setIsCameraActive, manualThumbsUp, setManualThumbsUp]);

  // If camera is explicitly turned off or fallback is active, run callback periodically
  useEffect(() => {
    if (!isCameraActive || keyboardMode) {
      const interval = setInterval(() => {
        const fallbackHands: HandData[] = [];
        fallbackHands.push({
          id: 'left',
          isUp: manualThumbsUp.left,
          thumbHeight: manualThumbsUp.left ? 0.35 : 0.05,
          x: 0.3,
          y: 0.5,
        });
        fallbackHands.push({
          id: 'right',
          isUp: manualThumbsUp.right,
          thumbHeight: manualThumbsUp.right ? 0.35 : 0.05,
          x: 0.7,
          y: 0.5,
        });
        onHandsDetected(fallbackHands);
      }, 100);

      return () => clearInterval(interval);
    }
  }, [isCameraActive, keyboardMode, manualThumbsUp, onHandsDetected]);

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Tracker Frame Container - Constrained to max 240px high to save vertical space */}
      <div className="relative aspect-video max-h-[220px] md:max-h-[260px] w-full rounded-2xl bg-neutral-900 border-2 border-slate-800 overflow-hidden shadow-2xl group flex items-center justify-center">
        {/* Hidden internal video element */}
        <video
          ref={videoRef}
          className="hidden"
          playsInline
          muted
        />

        {/* Floating Tracking Indicators */}
        <canvas
          ref={canvasRef}
          width={640}
          height={480}
          className={`absolute inset-0 w-full h-full object-cover z-10 transition-opacity duration-300 ${
            isCameraActive && isTracking ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Scanlines Overlay for retro feel */}
        {isCameraActive && isTracking && (
          <div className="absolute inset-0 scanlines pointer-events-none opacity-40 z-20" />
        )}

        {/* Camera Off / Fallback Graphic */}
        {(!isCameraActive || !isTracking) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 z-30 bg-neutral-950/90 grid-bg animate-fadeIn">
            {sdkLoading ? (
              <div className="flex flex-col items-center gap-2">
                <div className="w-8 h-8 border-3 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-zinc-400 font-medium text-xs">カメラSDKを読み込み中...</p>
              </div>
            ) : cameraPermissionError ? (
              <div className="flex flex-col items-center gap-2 max-w-sm">
                <AlertCircle className="w-8 h-8 text-rose-500 animate-pulse" />
                <h3 className="text-white font-bold text-sm">カメラアクセスエラー</h3>
                <p className="text-[10px] text-zinc-400 leading-tight">
                  カメラの許可がありません。キーボード操作で進行できます。
                </p>
                <button
                  onClick={() => setIsCameraActive(false)}
                  className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-[10px] font-semibold transition"
                >
                  キーボード操作を適用する
                </button>
              </div>
            ) : !isCameraActive ? (
              <div className="flex flex-col items-center gap-2">
                <div className="relative">
                  <Video className="w-10 h-10 text-zinc-600" />
                </div>
                <div className="max-w-md">
                  <h4 className="text-white font-bold text-xs">キーボード仮想手が稼得中</h4>
                  
                  {/* Keyboard Visual Indicators */}
                  <div className="flex gap-2 justify-center mt-2 scale-90">
                    <div className="flex flex-col items-center gap-1 p-2 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[9px] text-zinc-500 uppercase font-bold">右手 (画面左)</span>
                      <kbd className="px-2 py-0.5 bg-zinc-800 border border-zinc-600 rounded text-cyan-400 text-[10px] font-mono font-bold">Shift / A</kbd>
                      <span className={`text-[10px] font-bold ${manualThumbsUp.left ? 'text-emerald-400' : 'text-zinc-500'}`}>
                        {manualThumbsUp.left ? '👍 UP' : '👎 DOWN'}
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-1 p-2 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[9px] text-zinc-500 uppercase font-bold">左手 (画面右)</span>
                      <kbd className="px-2 py-0.5 bg-zinc-800 border border-zinc-600 rounded text-cyan-400 text-[10px] font-mono font-bold">Space / L</kbd>
                      <span className={`text-[10px] font-bold ${manualThumbsUp.right ? 'text-emerald-400' : 'text-zinc-500'}`}>
                        {manualThumbsUp.right ? '👍 UP' : '👎 DOWN'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Sparkles className="w-8 h-8 text-cyan-500 animate-pulse" />
                <h3 className="text-white font-bold text-xs">カメラ検出を待機中</h3>
                <p className="text-[10px] text-zinc-400 max-w-sm">
                  両手をカメラの前に出し、親指を立ててください。
                </p>
              </div>
            )}
          </div>
        )}

        {/* Live HUD Floating Labels */}
        {isCameraActive && isTracking && (
          <div className="absolute top-2 left-2 z-30 flex gap-2">
            <span className="bg-emerald-500 text-zinc-950 font-bold px-1.5 py-0.5 rounded text-[9px] flex items-center gap-1">
              DETECT_OK
            </span>
            <span className="bg-slate-950/85 border border-slate-800 text-cyan-400 px-1.5 py-0.5 rounded text-[9px] font-mono">
              HANDS_FOUND: {detectedCountSnapshot}/2
            </span>
          </div>
        )}

        {/* Dynamic Action Overlay Buttons rendered at bottom-left */}
        {overlayControls && (
          <div className="absolute bottom-2 left-2 z-40">
            {overlayControls}
          </div>
        )}
      </div>

      {/* Calibration and Quick Mode Controller - Extremely thin to optimize layout height */}
      <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-900 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs leading-none">
        {/* Sensitivity & Setting Column */}
        <div className="flex flex-col justify-center gap-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-zinc-300 flex items-center gap-1">
              <Sliders className="w-3.5 h-3.5 text-cyan-400" />
              親指の認識感度
            </label>
            <span className="text-[11px] font-mono font-bold text-cyan-400">{sensitivity.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="0.10"
            max="0.30"
            step="0.01"
            value={sensitivity}
            onChange={(e) => setSensitivity(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            title="調整用スライダー"
          />
        </div>

        {/* Input Toggle Column */}
        <div className="flex flex-col justify-center gap-1">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => {
                setIsCameraActive(true);
                setKeyboardMode(false);
              }}
              className={`py-1 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition ${
                isCameraActive && !keyboardMode
                  ? 'bg-cyan-500 text-zinc-950 shadow-md shadow-cyan-500/10'
                  : 'bg-slate-900 text-zinc-400 hover:text-white border border-slate-800'
              }`}
            >
              <Camera className="w-3 h-3" />
              カメラを使用
            </button>
            <button
              onClick={() => {
                setIsCameraActive(false);
                setKeyboardMode(true);
              }}
              className={`py-1 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition ${
                !isCameraActive || keyboardMode
                  ? 'bg-cyan-500 text-zinc-950 shadow-md shadow-cyan-500/10'
                  : 'bg-slate-900 text-zinc-400 hover:text-white border border-slate-800'
              }`}
            >
              <Keyboard className="w-3 h-3" />
              仮想キーボード
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
