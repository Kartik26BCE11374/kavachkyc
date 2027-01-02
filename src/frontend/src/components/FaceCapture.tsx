import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Check, Loader2, RefreshCw, ScanFace, ShieldCheck, TriangleAlert } from "lucide-react";
import clsx from "clsx";
import { demoHash, majorityHash, motionBetween, sampleFrame } from "../lib/face";

type Phase = "starting" | "live" | "capturing" | "done" | "blocked";

interface Props {
  mode: "enrol" | "verify";
  seed?: string;
  onCapture: (template: string, motion: number) => Promise<void> | void;
  busy?: boolean;
  error?: string | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function FaceCapture({ mode, seed = "kavach", onCapture, busy, error }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>("starting");
  const [hint, setHint] = useState("Warming up the camera…");
  const [motion, setMotion] = useState(0);
  const [demo, setDemo] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    setPhase("starting");
    setHint("Warming up the camera…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setDemo(false);
      setPhase("live");
      setHint("Centre your face in the ring, then capture");
    } catch {
      setPhase("blocked");
      setHint("No camera available on this device");
    }
  }, []);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  const capture = async () => {
    const video = videoRef.current;
    if (!video) return;
    setPhase("capturing");
    setHint("Hold still…");
    const frames = [];
    for (let i = 0; i < 3; i += 1) {
      frames.push(sampleFrame(video));
      setHint(i === 0 ? "Hold still…" : "Move slightly so we can prove it is live…");
      await sleep(320);
    }
    const movement = Math.round(
      ((motionBetween(frames[0].motion, frames[1].motion) +
        motionBetween(frames[1].motion, frames[2].motion)) /
        2) *
        10
    ) / 10;
    setMotion(movement);
    const template = majorityHash(frames.map((f) => f.hash));
    try {
      await onCapture(template, movement);
      setPhase("done");
      setHint("Captured");
    } catch {
      setPhase("live");
      setHint("Capture rejected — try again");
    }
  };

  const useDemo = async () => {
    setDemo(true);
    setPhase("capturing");
    setHint("Using a demo template — no camera on this device");
    await sleep(500);
    try {
      await onCapture(demoHash(seed), 3.2);
      setPhase("done");
      setHint("Demo template accepted");
    } catch {
      setPhase("live");
    }
  };

  const ring = phase === "done" ? "var(--low)" : phase === "capturing" ? "var(--medium)" : "var(--accent-line)";
  const liveness = Math.min(100, (motion / 6) * 100);

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="relative h-[148px] w-[148px] shrink-0">
          {/* orbital rings */}
          <div
            className="absolute inset-0 rounded-full border"
            style={{ borderColor: ring, boxShadow: `0 0 40px -14px ${ring}, inset 0 0 30px -18px ${ring}` }}
          />
          <div className="orbit absolute inset-[-6px] rounded-full border border-dashed border-[var(--line-2)] opacity-50" />
          {(phase === "capturing" || phase === "live") && (
            <div className="ring-pulse absolute inset-0 rounded-full border" style={{ borderColor: ring }} />
          )}
          <div className="absolute inset-[9px] overflow-hidden rounded-full bg-black/60">
            <video
              ref={videoRef}
              muted
              playsInline
              className={clsx("h-full w-full object-cover", (phase === "blocked" || demo) && "opacity-0")}
            />
            {(phase === "blocked" || demo) && (
              <div className="absolute inset-0 grid place-items-center text-[var(--muted)]">
                {demo ? <ScanFace size={36} /> : <CameraOff size={32} />}
              </div>
            )}
            {phase === "capturing" && <div className="scan-line" />}
            {/* crosshair ticks */}
            <span className="absolute left-1/2 top-1 h-3 w-px -translate-x-1/2 bg-white/25" />
            <span className="absolute bottom-1 left-1/2 h-3 w-px -translate-x-1/2 bg-white/25" />
            <span className="absolute left-1 top-1/2 h-px w-3 -translate-y-1/2 bg-white/25" />
            <span className="absolute right-1 top-1/2 h-px w-3 -translate-y-1/2 bg-white/25" />
          </div>
          {phase === "done" && (
            <div className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-[var(--low)] text-[#04080d] shadow-[0_0_22px_-4px_var(--low)]">
              <Check size={16} />
            </div>
          )}
        </div>

        <div className="w-full min-w-0 flex-1 space-y-2.5">
          <div className="flex items-center gap-2 text-[12.5px] font-medium">
            <ShieldCheck size={15} style={{ color: "var(--accent)" }} />
            {mode === "enrol" ? "Enrol your face" : "Face verification"}
            <span className="ml-auto mono text-[9px] uppercase tracking-[0.12em] text-[var(--faint)]">
              {phase === "done" ? "locked" : phase}
            </span>
          </div>
          <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">{hint}</p>

          {(phase === "live" || phase === "capturing" || motion > 0) && (
            <div>
              <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-[0.12em] text-[var(--faint)]">
                <span>Liveness</span>
                <span className="mono">{motion.toFixed(1)}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${liveness}%`,
                    background: liveness > 40 ? "var(--low)" : "var(--medium)",
                    boxShadow: `0 0 10px ${liveness > 40 ? "var(--low)" : "var(--medium)"}`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {phase === "live" && (
              <button type="button" className="btn btn-primary btn-sm" onClick={capture} disabled={busy}>
                {busy ? <Loader2 size={13} className="spin" /> : <Camera size={13} />} Capture
              </button>
            )}
            {phase === "capturing" && (
              <span className="pill pill-accent">
                <Loader2 size={12} className="spin" /> sampling
              </span>
            )}
            {phase === "done" && (
              <button type="button" className="btn btn-sm" onClick={start}>
                <RefreshCw size={13} /> Capture again
              </button>
            )}
            {phase === "blocked" && (
              <>
                <button type="button" className="btn btn-sm" onClick={start}>
                  <RefreshCw size={13} /> Retry camera
                </button>
                <button type="button" className="btn btn-sm" onClick={useDemo} disabled={busy}>
                  Use demo template
                </button>
              </>
            )}
            {motion > 0 && (
              <span className="pill pill-muted" title="Frame-to-frame movement — a still photo scores ~0">
                motion {motion.toFixed(1)}
              </span>
            )}
          </div>

          {demo && (
            <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-[var(--medium)]">
              <TriangleAlert size={12} className="mt-0.5 shrink-0" />
              Demo template: deterministic stand-in, not a real biometric match.
            </p>
          )}
          {error && (
            <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-[var(--critical)]">
              <TriangleAlert size={12} className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}
        </div>
      </div>
      <p className="text-[10.5px] leading-relaxed text-[var(--faint)]">
        Frames are reduced to a 64-bit hash on this device. No image, video or template leaves the browser — the server
        only ever compares hashes.
      </p>
    </div>
  );
}
