import React, { useEffect, useRef, useState } from "react";
import { ArrowUpCircle, Bell, CheckCheck, Loader2, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  AppUpdateNotification,
  DownloadProgressPayload,
  PendingInstallState,
} from "../types/app";
import { AppBadgeIcon } from "./AppBadgeIcon";

interface NotificationCenterProps {
  notifications: AppUpdateNotification[];
  downloadingMap: Record<string, DownloadProgressPayload>;
  pendingInstallMap: Record<string, PendingInstallState>;
  onUpdateApp: (appId: string) => void;
  onInspectApp: (appId: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  downloadingMap,
  pendingInstallMap,
  onUpdateApp,
  onInspectApp,
  onMarkAllRead,
  onClearAll,
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && unreadCount > 0) {
        onMarkAllRead();
      }
      return next;
    });
  };

  return (
    <div ref={rootRef} className="relative h-full">
      <button
        type="button"
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t("notifications.title")}
        title={t("notifications.title")}
        className="relative w-10 h-full flex items-center justify-center border-l border-[#1f1f24] text-[#8a8a96] hover:text-white hover:bg-[#141418] transition-colors cursor-pointer"
      >
        <Bell size={14} />
        {unreadCount > 0 && (
          <span className="absolute top-2.5 right-2 min-w-[14px] h-[14px] px-1 bg-[#f5c542] text-[#0b0b0c] font-mono-code text-[8.5px] font-bold flex items-center justify-center leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t("notifications.title")}
          className="absolute right-0 top-full mt-px z-50 w-80 sm:w-96 bg-[#101014] border border-[#2a2a33] shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 border-b border-[#1f1f26] flex items-center justify-between gap-2 bg-[#0d0d11]">
            <span className="font-mono-code text-[10px] font-bold tracking-[0.16em] text-[#f4f4f6] uppercase">
              {t("notifications.title")}
            </span>
            {notifications.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  title={t("notifications.markAllRead")}
                  className="text-[#8a8a96] hover:text-white transition-colors cursor-pointer"
                >
                  <CheckCheck size={13} />
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  title={t("notifications.clearAll")}
                  className="text-[#8a8a96] hover:text-[#f87171] transition-colors cursor-pointer"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}
          </div>

          {/* List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-[#1b1b22]">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center font-mono-code text-[10.5px] tracking-[0.14em] text-[#6b6b76] uppercase">
                {t("notifications.empty")}
              </div>
            ) : (
              notifications.map((item) => {
                const progress = downloadingMap[item.appId];
                const pending = pendingInstallMap[item.appId];
                const isBusy = Boolean(progress || pending);

                return (
                  <div
                    key={item.id}
                    className="p-3 flex items-center justify-between gap-3 hover:bg-[#16161c] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onInspectApp(item.appId);
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <AppBadgeIcon
                        repoId={item.appId}
                        iconKey={item.iconKey}
                        accentColor={item.accentColor}
                        isInstalled={true}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-sans font-semibold text-xs text-[#f4f4f6] truncate">
                          {item.appName}
                        </div>
                        <div className="font-mono-code text-[10px] text-[#f5c542] tracking-[0.06em] mt-0.5">
                          v{item.currentVersion} → v{item.latestVersion}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onUpdateApp(item.appId)}
                      className="h-7 px-2.5 bg-[#f2f1ee] hover:bg-white text-[#0b0b0c] font-mono-code text-[9.5px] font-bold tracking-[0.14em] uppercase flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {isBusy ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <ArrowUpCircle size={11} />
                      )}
                      <span>
                        {progress
                          ? `${Math.round(progress.percent)}%`
                          : pending
                          ? t("app.updating")
                          : t("app.update")}
                      </span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
