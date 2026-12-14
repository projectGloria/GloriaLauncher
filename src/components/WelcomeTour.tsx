import React, { useEffect, useLayoutEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Globe,
  Keyboard,
  LayoutGrid,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";

interface WelcomeTourProps {
  isOpen: boolean;
  onComplete: () => void;
}

interface TourStep {
  id: string;
  selector?: string;
  titleKey: string;
  bodyKey: string;
  icon: "welcome" | "search" | "language" | "settings" | "explore";
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    titleKey: "tour.steps.welcome.title",
    bodyKey: "tour.steps.welcome.body",
    icon: "welcome",
  },
  {
    id: "search",
    selector: '[data-tour="search-bar"]',
    titleKey: "tour.steps.search.title",
    bodyKey: "tour.steps.search.body",
    icon: "search",
  },
  {
    id: "language",
    selector: '[data-tour="language-switcher"]',
    titleKey: "tour.steps.language.title",
    bodyKey: "tour.steps.language.body",
    icon: "language",
  },
  {
    id: "settings",
    selector: '[data-tour="settings-button"]',
    titleKey: "tour.steps.settings.title",
    bodyKey: "tour.steps.settings.body",
    icon: "settings",
  },
  {
    id: "explore",
    selector: '[data-tour="view-switcher"]',
    titleKey: "tour.steps.explore.title",
    bodyKey: "tour.steps.explore.body",
    icon: "explore",
  },
];

const DEMO_WORD = "Lyra";

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const WelcomeTour: React.FC<WelcomeTourProps> = ({
  isOpen,
  onComplete,
}) => {
  const { t } = useTranslation();
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [demoLen, setDemoLen] = useState(1);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0]!;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  // Reset to step 0 whenever reopened
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  // Animated mini keystroke demo on the "search" step
  useEffect(() => {
    if (!isOpen || step.icon !== "search") return;
    setDemoLen(1);
    const timer = window.setInterval(() => {
      setDemoLen((prev) => (prev >= DEMO_WORD.length ? 1 : prev + 1));
    }, 550);
    return () => window.clearInterval(timer);
  }, [isOpen, step.icon]);

  // Measure the highlighted element's bounding rect
  useLayoutEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      if (!step.selector) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector(step.selector);
      if (!el) {
        setTargetRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setTargetRect(null);
        return;
      }
      setTargetRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [isOpen, step.selector]);

  // Keyboard controls: Escape to close, arrows / Enter to navigate
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onComplete();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        if (isLast) onComplete();
        else setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isLast, onComplete]);

  if (!isOpen) return null;

  const pad = 6;
  const cardWidth = 390;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  let cardStyle: React.CSSProperties;
  if (targetRect) {
    const preferBelowTop = targetRect.top + targetRect.height + pad + 14;
    const top =
      preferBelowTop + 260 > vh
        ? Math.max(16, targetRect.top - pad - 250)
        : preferBelowTop;
    const centerLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2;
    const left = Math.max(16, Math.min(vw - cardWidth - 16, centerLeft));
    cardStyle = {
      position: "fixed",
      top,
      left,
      width: Math.min(cardWidth, vw - 32),
    };
  } else {
    cardStyle = {
      position: "fixed",
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width: Math.min(430, vw - 32),
    };
  }

  const renderIcon = () => {
    switch (step.icon) {
      case "welcome":
        return (
          <img
            src="./gloria-red.png"
            alt=""
            draggable={false}
            className="w-11 h-11 rounded-full object-cover ring-1 ring-white/15"
          />
        );
      case "search":
        return (
          <div className="w-10 h-10 bg-[#0d1f26] border border-[#00f0ff]/40 flex items-center justify-center text-[#00f0ff]">
            <Keyboard size={18} />
          </div>
        );
      case "language":
        return (
          <div className="w-10 h-10 bg-[#0d1f26] border border-[#00f0ff]/40 flex items-center justify-center text-[#00f0ff]">
            <Globe size={18} />
          </div>
        );
      case "settings":
        return (
          <div className="w-10 h-10 bg-[#0d1f26] border border-[#00f0ff]/40 flex items-center justify-center text-[#00f0ff]">
            <Settings size={18} />
          </div>
        );
      case "explore":
        return (
          <div className="w-10 h-10 bg-[#0d1f26] border border-[#00f0ff]/40 flex items-center justify-center text-[#00f0ff]">
            <LayoutGrid size={18} />
          </div>
        );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] select-none"
      role="dialog"
      aria-modal="true"
      aria-label={t(step.titleKey)}
    >
      {/* Click-outside backdrop */}
      <div
        className={`fixed inset-0 transition-colors duration-250 ${
          targetRect ? "bg-transparent" : "bg-black/75 backdrop-blur-[3px]"
        }`}
        onClick={onComplete}
        aria-hidden="true"
      />

      {/* Spotlight cutout around targeted UI control */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none border border-[#00f0ff] transition-all duration-250 ease-out"
          style={{
            top: targetRect.top - pad,
            left: targetRect.left - pad,
            width: targetRect.width + pad * 2,
            height: targetRect.height + pad * 2,
            boxShadow:
              "0 0 0 9999px rgba(0, 0, 0, 0.74), 0 0 24px rgba(0, 240, 255, 0.4)",
          }}
        />
      )}

      {/* Floating Tour Card */}
      <div
        style={cardStyle}
        onClick={(e) => e.stopPropagation()}
        className="z-10 bg-[#0e0e13] border border-[#2c2c38] shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden transition-all duration-200"
      >
        {/* Top Accent Bar */}
        <div className="h-[2px] w-full bg-gradient-to-r from-[#dc143c] via-[#00f0ff] to-[#dc143c]" />

        <div className="p-5">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3 mb-3.5">
            <div className="flex items-center gap-3 min-w-0">
              {renderIcon()}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono-code text-[9.5px] font-semibold tracking-[0.18em] text-[#00f0ff] uppercase">
                  <Sparkles size={10} />
                  <span>
                    {String(stepIndex + 1).padStart(2, "0")} /{" "}
                    {String(TOUR_STEPS.length).padStart(2, "0")}
                  </span>
                </div>
                <h2 className="font-display font-extrabold text-[17px] text-[#f4f4f6] leading-tight mt-0.5">
                  {t(step.titleKey)}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onComplete}
              aria-label={t("tour.skip")}
              title={t("tour.skip")}
              className="w-7 h-7 flex items-center justify-center bg-[#15151b] hover:bg-[#23232c] border border-[#2a2a35] text-[#8a8a96] hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          </div>

          {/* Description */}
          <p className="text-[12.5px] text-[#b4b4c0] leading-relaxed">
            {t(step.bodyKey)}
          </p>

          {/* Mini animated keystroke demo on the Type-to-Search step */}
          {step.icon === "search" && (
            <div className="mt-4 px-4 py-3 bg-[#0a0a0e] border border-[#22222c] flex items-center justify-center gap-1.5">
              {Array.from(DEMO_WORD.slice(0, demoLen)).map((ch, idx) => (
                <span
                  key={`${idx}-${ch}-${demoLen}`}
                  className={`inline-flex items-center justify-center w-8 h-9 font-display font-bold text-lg border ${
                    idx === demoLen - 1
                      ? "bg-[#0e1e24] border-[#00f0ff]/70 text-white animate-[gloria-key-pop_200ms_ease-out]"
                      : "bg-[#14141a] border-[#262632] text-[#d4d4dc]"
                  }`}
                >
                  {ch}
                </span>
              ))}
              <span className="inline-block w-[2px] h-7 bg-[#00f0ff] ml-0.5 animate-[gloria-caret-blink_900ms_steps(2,end)_infinite]" />
            </div>
          )}

          {/* Step Dots + Controls */}
          <div className="mt-5 pt-3.5 border-t border-[#1e1e26] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  aria-label={`Step ${idx + 1}`}
                  className={`h-1.5 transition-all cursor-pointer ${
                    idx === stepIndex
                      ? "w-5 bg-[#00f0ff]"
                      : "w-1.5 bg-[#2e2e3a] hover:bg-[#525266]"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {!isFirst ? (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="h-8 px-2.5 bg-[#15151b] hover:bg-[#22222c] border border-[#2b2b36] text-[#a1a1aa] hover:text-white font-mono-code text-[10px] tracking-[0.14em] uppercase flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={12} />
                  <span>{t("tour.back")}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onComplete}
                  className="h-8 px-2.5 text-[#7c7c88] hover:text-[#d4d4dc] font-mono-code text-[10px] tracking-[0.14em] uppercase transition-colors cursor-pointer"
                >
                  {t("tour.skip")}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (isLast) onComplete();
                  else setStepIndex((i) => i + 1);
                }}
                className="h-8 px-3.5 bg-[#f2f1ee] hover:bg-white text-[#0b0b0c] font-mono-code text-[10px] font-bold tracking-[0.16em] uppercase flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>{isLast ? t("tour.finish") : t("tour.next")}</span>
                {!isLast && <ChevronRight size={12} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
