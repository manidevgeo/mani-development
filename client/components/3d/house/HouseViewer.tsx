"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Focus, LoaderCircle, Pause, Play, RotateCcw, SkipBack } from "lucide-react";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";
import { HouseDrawing } from "./HouseDrawing";
import { STAGE_COUNT, stageAt, type BuildState } from "./stages";

// three.js + R3F live in their own chunk, fetched only when the viewer nears the viewport.
const HouseScene = dynamic(() => import("./HouseScene"), { ssr: false });

type Status = "idle" | "loading" | "ready" | "unsupported" | "error";

/** Time each stage gets during the automatic build: its ~1.9 s animation plus a short pause. */
const STEP_MS = 2400;

const pad = (n: number) => String(n).padStart(2, "0");

function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Catches failures while loading or running the scene (chunk errors, shader compile errors). */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[house-3d]", error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function IconButton({ label, onClick, children, className }: { label: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx("inline-grid size-9 shrink-0 place-items-center rounded-full transition-colors [&_svg]:size-4", className ?? "text-ink hover:bg-ink/8")}
    >
      {children}
    </button>
  );
}

/**
 * The homepage's 3D house. It builds itself automatically, stage by stage, from an empty plot to
 * the finished home, then rests on the completed house. A compact control bar plays, pauses and
 * restarts the build, scrubs through it (the track is a slider; arrow keys step a whole stage) and
 * resets the view. Visitors who prefer reduced motion see the finished house straight away. Until
 * the first WebGL frame, and permanently when 3D is unavailable, a line drawing is shown instead.
 */
export function HouseViewer({ className }: { className?: string }) {
  const { t } = useTranslation("house");
  const labels = t("stages", { returnObjects: true });
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const [status, setStatus] = useState<Status>("idle");
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [docVisible, setDocVisible] = useState(true);
  const [pageIdle, setPageIdle] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // React only hears about whole-stage changes; per-frame progress goes straight to the DOM.
  const [stage, setStage] = useState(1);
  const [complete, setComplete] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [viewResetToken, setViewResetToken] = useState(0);
  const build = useRef<BuildState>({ p: 0, playing: false, target: null, invalidate: () => {} });
  const started = useRef(false);
  const rangeRef = useRef<HTMLInputElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const nearIO = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "600px 0px" });
    const seenIO = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: "100px 0px" });
    nearIO.observe(el);
    seenIO.observe(el);
    const onVis = () => setDocVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => {
      nearIO.disconnect();
      seenIO.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // Next.js keeps visited routes mounted in a hidden <Activity>, and R3F deliberately keeps its root
  // alive there. Unmount the scene when hidden so the WebGL context and GPU memory are released;
  // it reloads when the page is shown again, at the same build progress.
  useLayoutEffect(
    () => () => {
      setNear(false);
      setOnScreen(false);
      setStatus((s) => (s === "loading" || s === "ready" ? "idle" : s));
    },
    [],
  );

  // The viewer opens the homepage, so "near" is true at once. three.js (about 266 KB compressed)
  // therefore waits until the page has loaded and the browser is idle, leaving the network and the
  // main thread to the text, fonts and first images; the drawing shows meanwhile.
  useEffect(() => {
    let cancel = () => {};
    const start = () => {
      if (typeof window.requestIdleCallback === "function") {
        const id = window.requestIdleCallback(() => setPageIdle(true), { timeout: 2000 });
        cancel = () => window.cancelIdleCallback(id);
      } else {
        const id = window.setTimeout(() => setPageIdle(true), 200);
        cancel = () => window.clearTimeout(id);
      }
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      cancel();
    };
  }, []);

  // Decide once the viewer is near: unsupported devices keep the drawing and never download three.js.
  useEffect(() => {
    if (!near || !pageIdle || status !== "idle") return;
    // Start the automatic build once per visit; a remount (route shown again) resumes where it was.
    if (!started.current) {
      started.current = true;
      Object.assign(build.current, { p: reducedMotion ? STAGE_COUNT : 0, playing: !reducedMotion, target: null });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time capability check after the viewer nears the viewport
    setStatus(supportsWebGL() ? "loading" : "unsupported");
  }, [near, pageIdle, status, reducedMotion]);

  // Turning reduced motion on mid-build finishes the house at once.
  useEffect(() => {
    const b = build.current;
    if (!reducedMotion || !b.playing) return;
    Object.assign(b, { p: STAGE_COUNT, playing: false, target: null });
    b.invalidate();
  }, [reducedMotion]);

  const syncTrack = useCallback((p: number) => {
    const frac = p / STAGE_COUNT;
    if (rangeRef.current) rangeRef.current.value = String(p);
    if (fillRef.current) fillRef.current.style.clipPath = `inset(0 ${(1 - frac) * 100}% 0 0)`;
    if (knobRef.current) knobRef.current.style.left = `${frac * 100}%`;
  }, []);

  const onProgress = useCallback((p: number) => {
    syncTrack(p);
    setStage(stageAt(p));
    setComplete(p >= STAGE_COUNT);
    setPlaying(build.current.playing);
  }, [syncTrack]);

  const ready = status === "ready";
  // The control bar mounts after the first frames have already reported progress.
  useLayoutEffect(() => {
    if (ready) syncTrack(build.current.p);
  }, [ready, syncTrack]);

  const onReady = useCallback(() => setStatus("ready"), []);
  const onError = useCallback(() => setStatus("error"), []);
  const retry = () => {
    setAttempt((a) => a + 1);
    setStatus("loading");
  };

  const control = (patch: Partial<BuildState>) => {
    const b = build.current;
    Object.assign(b, patch);
    setPlaying(b.playing);
    b.invalidate();
  };
  const restart = () => control({ p: 0, target: null, playing: true });
  const togglePlay = () => {
    if (complete) restart();
    else control({ playing: !build.current.playing, target: null });
  };
  const seek = (p: number) => control({ p, target: null, playing: false });
  // Arrow keys and Page Up/Down step to the end of the next/previous stage; Home/End jump to the ends.
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const p = build.current.target ?? build.current.p;
    const to: Record<string, number> = {
      ArrowRight: Math.floor(p + 1e-3) + 1,
      ArrowUp: Math.floor(p + 1e-3) + 1,
      PageUp: Math.floor(p + 1e-3) + 1,
      ArrowLeft: Math.ceil(p - 1e-3) - 1,
      ArrowDown: Math.ceil(p - 1e-3) - 1,
      PageDown: Math.ceil(p - 1e-3) - 1,
      Home: 0,
      End: STAGE_COUNT,
    };
    if (!(e.key in to)) return;
    e.preventDefault();
    control({ target: Math.min(STAGE_COUNT, Math.max(0, to[e.key])), playing: false });
  };

  const mounted = status === "loading" || ready;
  const stageName = complete ? t("ui.completed") : (labels[stage - 1]?.short ?? "");
  const segments = Array.from({ length: STAGE_COUNT }, (_, i) => <span key={i} className="h-full flex-1 rounded-full bg-current" />);

  return (
    <div ref={ref} className={cx("relative overflow-hidden", className)}>
      <p className="sr-only">{t("ui.modelLabel")}</p>

      {/* Drawing: visible until the first WebGL frame, and permanently if 3D is unavailable. */}
      <div className={cx("absolute inset-0 grid place-items-center p-6 transition-opacity duration-700", ready ? "opacity-0" : "opacity-100")} aria-hidden={ready || undefined}>
        <HouseDrawing className="size-full" label={t("ui.drawingLabel")} />
      </div>

      {mounted && (
        <div className={cx("absolute inset-0 transition-opacity duration-700", ready ? "opacity-100" : "opacity-0")}>
          <SceneBoundary key={attempt} onError={onError}>
            <HouseScene
              buildRef={build}
              onProgress={onProgress}
              cameraStage={STAGE_COUNT}
              viewResetToken={viewResetToken}
              // No frame around the hero model, so leave room for the whole plot and its shadow.
              distanceScale={1.32}
              active={onScreen && docVisible}
              reducedMotion={reducedMotion}
              onReady={onReady}
              onError={onError}
            />
          </SceneBoundary>
        </div>
      )}

      {/* Bottom: status messages while loading, then the construction controls. */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 sm:inset-x-4 sm:bottom-4">
        <div aria-live="polite">
          {status === "loading" && (
            <p className="t-meta inline-flex items-center gap-2 bg-night/85 px-3 py-1.5 text-night-ink">
              <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
              {t("ui.loading")}
            </p>
          )}
          {status === "unsupported" && (
            <p className="t-meta bg-night/85 px-3 py-2 text-night-ink">{t("ui.unsupported")}</p>
          )}
          {status === "error" && (
            <p className="t-meta pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 bg-night/85 px-3 py-2 text-night-ink">
              {t("ui.error")}
              <button type="button" onClick={retry} className="underline underline-offset-4 hover:text-accent-fg">
                {t("ui.retry")}
              </button>
            </p>
          )}
        </div>

        {ready && (
          // Decorative progress readout (the model itself is described by the sr-only text above).
          <div aria-hidden className="t-meta flex min-w-0 items-center gap-2.5 bg-paper/85 px-3 py-1.5 text-ink-soft">
            <span className="tabular-nums">
              <span className="text-ink">{pad(shown)}</span> / {pad(STAGE_COUNT)}
            </span>
            <span className="h-px w-10 bg-line-strong sm:w-14">
              <span className="block h-full bg-accent transition-[width] duration-700" style={{ width: `${(shown / STAGE_COUNT) * 100}%` }} />
            </span>
            <span className="truncate text-ink">{labels[shown - 1]?.short}</span>
          </div>
        )}
      </div>

      {ready && !animate && !reducedMotion && (
        <button
          type="button"
          onClick={replay}
          className="absolute top-3 right-3 inline-flex h-10 items-center gap-2 border border-line bg-paper/85 px-3.5 text-[0.82rem] text-ink transition-colors hover:bg-paper sm:top-4 sm:right-4"
        >
          <RotateCcw aria-hidden className="size-3.5" />
          {t("ui.replay")}
        </button>
      )}
      {ready && (
        <>
          <p className="t-meta pointer-events-none absolute top-4 left-4 hidden pr-4 text-muted [@media(pointer:fine)]:sm:block">{t("ui.dragHint")}</p>
          <p className="t-meta pointer-events-none absolute top-4 left-4 hidden pr-4 text-muted [@media(pointer:coarse)]:block">{t("ui.touchHint")}</p>
        </>
      )}
    </div>
  );
}
