import React from "react";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";

interface TypeSearchOverlayProps {
  query: string;
  visible: boolean;
  matchCount: number;
  pulseKey: number;
}

/**
 * Centered floating keystroke HUD shown when the user types anywhere in the
 * launcher to filter apps on the fly.
 */
export const TypeSearchOverlay: React.FC<TypeSearchOverlayProps> = ({
  query,
  visible,
  matchCount,
  pulseKey,
}) => {
  const { t } = useTranslation();

  if (!visible && !query) return null;

  const chars = Array.from(query);

  return (
    <div
      aria-live="polite"
      className={`fixed inset-0 z-40 pointer-events-none flex items-center justify-center transition-all duration-200 ${
        visible ? "opacity-100 scale-100" : "opacity-0 scale-95"
      }`}
    >
      <div className="relative min-w-[240px] max-w-[82vw] px-7 py-5 bg-[#0c0c10]/92 backdrop-blur-md border border-[#2a2a36] shadow-[0_24px_80px_rgba(0,0,0,0.75),0_0_0_1px_rgba(0,240,255,0.12)]">
        {/* Top glowing cyan accent line */}
        <div
          className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#00f0ff] to-transparent opacity-85"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-6 mb-3">
          <div className="flex items-center gap-2 font-mono-code text-[10px] font-semibold tracking-[0.2em] text-[#00f0ff] uppercase">
            <Search size={11} />
            <span>{t("typeSearch.label")}</span>
          </div>
          <span className="font-mono-code text-[10px] tracking-[0.14em] uppercase text-[#8a8a96]">
            {matchCount > 0
              ? t("typeSearch.matches", { count: matchCount })
              : t("typeSearch.noMatches")}
          </span>
        </div>

        {/* Animated Keystrokes */}
        <div className="flex items-center justify-center flex-wrap gap-1 min-h-[52px] py-1">
          {chars.length > 0 ? (
            chars.map((ch, idx) => {
              const isLatest = idx === chars.length - 1;
              return (
                <span
                  key={isLatest ? `${idx}-${pulseKey}` : `${idx}-${ch}`}
                  className={`inline-flex items-center justify-center min-w-[28px] px-2 h-11 font-display font-extrabold text-3xl tracking-tight border ${
                    isLatest
                      ? "bg-[#0e1e24] border-[#00f0ff]/70 text-white shadow-[0_0_18px_rgba(0,240,255,0.28)] animate-[gloria-key-pop_220ms_cubic-bezier(0.22,1,0.36,1)]"
                      : "bg-[#14141a] border-[#262632] text-[#f2f1ee]"
                  }`}
                >
                  {ch === " " ? "\u00A0" : ch}
                </span>
              );
            })
          ) : (
            <span className="font-mono-code text-xs tracking-[0.16em] text-[#6b6b76] uppercase">
              {t("typeSearch.cleared")}
            </span>
          )}
          {chars.length > 0 && (
            <span
              className="inline-block w-[3px] h-9 ml-1 bg-[#00f0ff] animate-[gloria-caret-blink_900ms_steps(2,end)_infinite]"
              aria-hidden="true"
            />
          )}
        </div>

        {/* Footer hint */}
        <div className="mt-3 pt-2.5 border-t border-[#1d1d26] flex items-center justify-center gap-3 font-mono-code text-[9.5px] tracking-[0.14em] text-[#71717a] uppercase">
          <span>{t("typeSearch.escHint")}</span>
        </div>
      </div>
    </div>
  );
};
