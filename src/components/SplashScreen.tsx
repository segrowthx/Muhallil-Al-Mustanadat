"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LogoMark } from "./Wordmark";
import { Button } from "./ui/Button";

export const SPLASH_SEEN_KEY = "muhallil.splash.seen";
const SLIDE_MS = 3200;
const EXIT_MS = 420;

/** Animation delay helper — every element uses fill-mode "both" so it stays hidden until its turn. */
const d = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

interface Slide {
  title: string;
  body: string;
  art: ReactNode;
}

/* ---------- slide illustrations (built from the app's own UI pieces) ---------- */

function BrandArt() {
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative">
        <span aria-hidden className="absolute inset-0 animate-ping rounded-[20px] bg-accent/20 [animation-duration:2.4s]" />
        <div className="animate-pop">
          <LogoMark size={88} />
        </div>
      </div>
      <div className="flex flex-col items-center gap-1">
        <span lang="ar" dir="rtl" className="animate-from-right text-[32px] leading-[48px] font-semibold text-ink" style={d(250)}>
          محلل المستندات
        </span>
        <span lang="en" className="animate-from-left text-body-sm text-ink-2" style={d(400)}>
          Muhallil al-Mustanadat
        </span>
      </div>
    </div>
  );
}

function MiniFile({ name, kind, delay, readyAt }: { name: string; kind: string; delay: number; readyAt: number }) {
  return (
    <div className="flex animate-drop items-center gap-3 rounded-md border border-line bg-surface p-3 shadow-card" style={d(delay)}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-accent-subtle text-[10px] text-accent">
        {kind}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-body-sm text-ink">{name}</span>
        <span className="relative h-6">
          {/* Processing pill, replaced by Ready */}
          <span
            className="absolute inset-y-0 left-0 inline-flex animate-fade-out items-center gap-1 rounded-full bg-processing-bg px-2 text-label whitespace-nowrap text-processing"
            style={d(readyAt)}
          >
            <span className="size-1.5 rounded-full bg-processing" /> Processing…
          </span>
          <span
            className="absolute inset-y-0 left-0 inline-flex animate-pop items-center gap-1 rounded-full bg-success-bg px-2 text-label whitespace-nowrap text-success"
            style={d(readyAt)}
          >
            <span className="size-1.5 rounded-full bg-success" /> Ready
          </span>
        </span>
      </span>
    </div>
  );
}

function UploadArt() {
  return (
    <div className="flex w-full max-w-[300px] flex-col gap-3 rounded-lg border-[1.5px] border-dashed border-accent bg-accent-subtle/60 p-4">
      <p className="animate-splash-in text-center text-label text-accent">Upload Your Files</p>
      <MiniFile name="Lease_policy_2026.pdf" kind="PDF" delay={250} readyAt={1500} />
      <MiniFile name="Onboarding_guide.docx" kind="DOCX" delay={550} readyAt={2000} />
    </div>
  );
}

function AskArt() {
  return (
    <div className="flex w-full max-w-[320px] flex-col gap-3">
      <div className="flex justify-end">
        <span className="animate-from-right rounded-lg bg-accent px-4 py-2.5 text-body-sm text-on-accent">
          When is payment due?
        </span>
      </div>
      <div className="relative min-h-[132px]">
        {/* Thinking dots, then the cited answer */}
        <span
          className="absolute left-0 top-0 flex animate-fade-out gap-1 rounded-lg border border-line bg-surface px-4 py-3"
          style={d(1200)}
        >
          {[0, 150, 300].map((x) => (
            <span key={x} className="size-1.5 animate-dot rounded-full bg-accent" style={d(x)} />
          ))}
        </span>
        <div
          className="flex animate-from-left flex-col gap-2 rounded-lg border border-line bg-surface p-3 shadow-card"
          style={d(1450)}
        >
          <p className="text-body-sm text-ink">Payment is due within 30 days of the invoice date.</p>
          <div className="flex animate-splash-in items-center gap-2 rounded-md border border-line p-2" style={d(1850)}>
            <span className="flex size-7 items-center justify-center rounded-sm bg-accent-subtle text-[10px] text-accent">PDF</span>
            <span className="flex flex-col">
              <span className="text-caption text-ink">Lease_policy_2026.pdf</span>
              <span className="text-caption text-muted">p. 4</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const SLIDES: Slide[] = [
  {
    title: "Your private document assistant",
    body: "Ask questions about your own PDF and Word files. No sign-up, no account.",
    art: <BrandArt />,
  },
  {
    title: "Upload your files",
    body: "Drop in a PDF or Word document. It's prepared in moments, then you're ready to ask.",
    art: <UploadArt />,
  },
  {
    title: "Ask and get cited answers",
    body: "Every answer points to the page or section it came from. Your files stay private to this browser session.",
    art: <AskArt />,
  },
];

/* ---------- splash ---------- */

/**
 * Intro shown once per browser session before the workspace.
 * Auto-advances, can be skipped at any time, and calls onDone when finished.
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const finished = useRef(false);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    try {
      sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
    } catch {
      /* storage blocked — the intro may show again next visit, which is harmless */
    }
    setLeaving(true);
    setTimeout(onDone, EXIT_MS);
  }, [onDone]);

  const next = useCallback(() => {
    setIndex((i) => {
      if (i >= SLIDES.length - 1) {
        finish();
        return i;
      }
      return i + 1;
    });
  }, [finish]);

  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // Auto-advance; restarting the timer whenever the slide changes
  useEffect(() => {
    if (leaving) return;
    const t = setTimeout(next, SLIDE_MS);
    return () => clearTimeout(t);
  }, [index, leaving, next]);

  useEffect(() => {
    nextBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [finish, next, prev]);

  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;

  return (
    <div
      data-splash-root
      role="dialog"
      aria-modal="true"
      aria-roledescription="carousel"
      aria-label="Welcome to Muhallil al-Mustanadat"
      className={`fixed inset-0 z-[60] flex flex-col overflow-hidden bg-app ${leaving ? "animate-splash-out" : ""}`}
    >
      {/* Soft accent glow, decorative */}
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-accent-subtle blur-3xl" />

      <div className="relative mx-auto flex w-full max-w-[440px] flex-1 flex-col px-6 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        {/* Progress segments — same rhythm on every slide; click to jump */}
        <div className="flex items-center gap-3">
          <div className="flex flex-1 gap-1.5" role="tablist" aria-label="Intro slides">
            {SLIDES.map((s, i) => (
              <button
                key={s.title}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Slide ${i + 1} of ${SLIDES.length}: ${s.title}`}
                onClick={() => setIndex(i)}
                className="group flex h-6 flex-1 items-center"
              >
                <span className="h-1 w-full overflow-hidden rounded-full bg-line group-hover:bg-line-strong">
                  <span
                    key={i === index ? `active-${index}` : `idle-${i}`}
                    className={`block h-full origin-left rounded-full bg-accent ${
                      i < index ? "" : i === index ? "animate-progress" : "scale-x-0"
                    }`}
                    style={i === index ? { animationDuration: `${SLIDE_MS}ms` } : undefined}
                  />
                </span>
              </button>
            ))}
          </div>
          <Button variant="ghost" onClick={finish}>
            Skip
          </Button>
        </div>

        {/* Slide — keyed so the same entrance animation replays on every slide */}
        <div key={index} className="flex flex-1 flex-col items-center justify-center gap-10 py-8 text-center">
          <div className="flex min-h-[220px] w-full animate-splash-in items-center justify-center text-start">
            {slide.art}
          </div>
          <div className="flex flex-col gap-3" aria-live="polite">
            <h2 className="animate-splash-in text-display text-ink" style={d(120)}>
              {slide.title}
            </h2>
            <p className="animate-splash-in text-body text-ink-2" style={d(220)}>
              {slide.body}
            </p>
          </div>
        </div>

        <Button ref={nextBtn} fullWidth onClick={next} className="min-h-11 text-[15px]">
          {last ? "Get started" : "Next"}
        </Button>
        <p className="mt-3 hidden text-center text-caption text-muted sm:block">Use ← → to move, Esc to skip</p>
      </div>
    </div>
  );
}
