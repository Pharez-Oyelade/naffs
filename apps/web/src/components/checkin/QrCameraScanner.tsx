'use client';

import { Camera, CameraOff, Flashlight, FlashlightOff, Keyboard, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

export interface QrCameraScannerProps {
  paused: boolean;
  onScan: (rawValue: string, source: 'camera' | 'keyboard') => void;
}

export function QrCameraScanner({ paused, onScan }: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScanRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const pausedRef = useRef(paused);
  const onScanRef = useRef(onScan);

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [engineLabel, setEngineLabel] = useState<'BarcodeDetector' | 'jsQR' | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualInput, setManualInput] = useState('');

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
    setCameraState('idle');
  }, []);

  const emitScan = useCallback((rawValue: string, source: 'camera' | 'keyboard') => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    const now = Date.now();
    if (
      source === 'camera' &&
      lastScanRef.current.value === trimmed &&
      now - lastScanRef.current.at < 2600
    ) {
      return;
    }
    lastScanRef.current = { value: trimmed, at: now };
    onScanRef.current(trimmed, source);
  }, []);

  const startCamera = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError(
        'Camera access is unavailable in this browser (requires HTTPS or localhost). Use Ticket Code entry or Manual Lookup below.',
      );
      return;
    }

    stopCamera();
    setCameraState('starting');
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;

      const track = stream.getVideoTracks()[0];
      if (track && typeof track.getCapabilities === 'function') {
        const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
        setTorchSupported(Boolean(caps.torch));
      }

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      setCameraState('active');
    } catch (err) {
      stopCamera();
      setCameraState('error');
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in browser settings or use Manual Lookup below.'
          : 'Could not open rear camera. You can still type/paste a QR token or Ticket ID below.';
      setCameraError(msg);
    }
  }, [stopCamera]);

  // Cleanup camera stream on unmount
  useEffect(() => stopCamera, [stopCamera]);

  // Continuous QR frame decode loop (BarcodeDetector preferred, jsQR fallback for iOS/Firefox)
  useEffect(() => {
    if (cameraState !== 'active') return;
    let cancelled = false;
    let timerId: number | undefined;
    let detector: BarcodeDetectorLike | null = null;
    let jsQrFn: ((data: Uint8ClampedArray, w: number, h: number) => { data: string } | null) | null =
      null;

    async function initAndLoop() {
      const GlobalDetector = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
      ).BarcodeDetector;

      if (GlobalDetector) {
        try {
          const formats =
            typeof GlobalDetector.getSupportedFormats === 'function'
              ? await GlobalDetector.getSupportedFormats()
              : ['qr_code'];
          if (formats.includes('qr_code')) {
            detector = new GlobalDetector({ formats: ['qr_code'] });
            if (!cancelled) setEngineLabel('BarcodeDetector');
          }
        } catch {
          detector = null;
        }
      }

      if (!detector) {
        try {
          const mod = await import('jsqr');
          jsQrFn = mod.default;
          if (!cancelled) setEngineLabel('jsQR');
        } catch {
          if (!cancelled) {
            setCameraError('QR decoder failed to initialize. Use manual ticket entry below.');
          }
          return;
        }
      }

      const tick = async () => {
        if (cancelled) return;
        const video = videoRef.current;

        if (!pausedRef.current && video && video.readyState >= 2 && video.videoWidth > 0) {
          try {
            if (detector) {
              const found = await detector.detect(video);
              const first = found.find((b) => b.rawValue)?.rawValue;
              if (first) emitScan(first, 'camera');
            } else if (jsQrFn && canvasRef.current) {
              const canvas = canvasRef.current;
              const targetW = Math.min(640, video.videoWidth);
              const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW);
              if (canvas.width !== targetW || canvas.height !== targetH) {
                canvas.width = targetW;
                canvas.height = targetH;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, targetW, targetH);
                const imgData = ctx.getImageData(0, 0, targetW, targetH);
                const decoded = jsQrFn(imgData.data, targetW, targetH);
                if (decoded?.data) emitScan(decoded.data, 'camera');
              }
            }
          } catch {
            // Ignore transient single-frame read errors
          }
        }

        if (!cancelled) {
          timerId = window.setTimeout(() => {
            void tick();
          }, 140);
        }
      };

      void tick();
    }

    void initAndLoop();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [cameraState, emitScan]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Ignore if device refuses torch constraint
    }
  }

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    if (!manualInput.trim()) return;
    emitScan(manualInput, 'keyboard');
    setManualInput('');
  }

  return (
    <div className="space-y-4">
      {/* Camera Viewport */}
      <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black shadow-xl">
        <div className="relative aspect-[4/3] w-full bg-[#140305]">
          <video
            ref={videoRef}
            muted
            playsInline
            aria-label="Live camera viewfinder for scanning NaFFS QR passes"
            className={`h-full w-full object-cover ${cameraState === 'active' ? 'opacity-100' : 'opacity-0'}`}
          />
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {/* Targeting Reticle Overlay when camera active */}
          {cameraState === 'active' ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center p-8"
            >
              <div className="relative h-52 w-52 rounded-2xl border-2 border-[var(--brand-amber-bright)]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]">
                <span className="absolute -top-0.5 -left-0.5 h-6 w-6 rounded-tl-xl border-t-4 border-l-4 border-[var(--brand-amber-light)]" />
                <span className="absolute -top-0.5 -right-0.5 h-6 w-6 rounded-tr-xl border-t-4 border-r-4 border-[var(--brand-amber-light)]" />
                <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-xl border-b-4 border-l-4 border-[var(--brand-amber-light)]" />
                <span className="absolute -right-0.5 -bottom-0.5 h-6 w-6 rounded-br-xl border-r-4 border-b-4 border-[var(--brand-amber-light)]" />
              </div>
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--brand-amber-bright)]/35 bg-[var(--brand-navy)] text-[var(--brand-amber-light)]">
                {cameraState === 'error' ? (
                  <CameraOff className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <Camera className="h-7 w-7" aria-hidden="true" />
                )}
              </div>
              <div className="max-w-xs space-y-1">
                <p className="text-sm font-bold text-white">
                  {cameraState === 'starting'
                    ? 'Starting rear camera…'
                    : cameraState === 'error'
                      ? 'Camera Unavailable'
                      : 'Ready to Scan QR Passes'}
                </p>
                <p className="text-xs leading-relaxed text-stone-300">
                  {cameraError ??
                    'Tap Start Camera below to scan Ed25519 QR codes offline in under 100ms.'}
                </p>
              </div>
              <button
                type="button"
                disabled={cameraState === 'starting'}
                onClick={() => void startCamera()}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--brand-amber-bright)] px-6 py-3 text-sm font-extrabold text-[var(--brand-navy)] transition-colors hover:bg-[var(--brand-amber-light)] disabled:opacity-50"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>{cameraState === 'error' ? 'Retry Camera' : 'Start Camera Scanner'}</span>
              </button>
            </div>
          )}

          {/* Top Controls inside Camera Frame */}
          {cameraState === 'active' ? (
            <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
              <span className="rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-[var(--brand-amber-light)] backdrop-blur-xs">
                {paused ? 'Paused' : `Live · ${engineLabel ?? 'QR'}`}
              </span>

              <div className="flex items-center gap-2">
                {torchSupported ? (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    aria-label={torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-xs hover:bg-black/90"
                  >
                    {torchOn ? (
                      <FlashlightOff className="h-4 w-4 text-[var(--brand-amber-light)]" />
                    ) : (
                      <Flashlight className="h-4 w-4" />
                    )}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-black/70 px-3 text-xs font-semibold text-white backdrop-blur-xs hover:bg-black/90"
                >
                  <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Direct Code / USB Scanner / Paste Fallback Input */}
      <form
        onSubmit={handleManualSubmit}
        className="rounded-2xl border border-white/15 bg-[#2e050a] p-4"
      >
        <label
          htmlFor="direct-qr-input"
          className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--brand-amber-light)]"
        >
          <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ticket ID or QR Token (USB Scanner / Quick Entry)</span>
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="direct-qr-input"
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="STUD-4821, ALUM-5527, or NAFFS1...."
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="min-h-12 flex-1 rounded-xl border border-white/20 bg-[#1a0205] px-3.5 font-mono text-sm text-white placeholder:text-stone-400 focus-visible:border-[var(--brand-amber-bright)]"
          />
          <button
            type="submit"
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--brand-amber-bright)] px-4 text-sm font-extrabold text-[var(--brand-navy)] hover:bg-[var(--brand-amber-light)]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Verify</span>
          </button>
        </div>
      </form>
    </div>
  );
}
