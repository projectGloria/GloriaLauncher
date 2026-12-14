import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import type {
  AppCategory,
  AppUpdateNotification,
  DownloadProgressPayload,
  GloriaAppEntry,
  InstalledAppRecord,
  PendingInstallState,
  ReleaseAssetInfo,
} from "./types/app";
import {
  fetchAppReleaseInfo,
  getCachedSyncedApps,
  pickPreferredReleaseAsset,
  syncCatalogWithGitHub,
} from "./services/githubService";
import {
  configureTray,
  getInstalledAppsMap,
  installDesktopAppRelease,
  isTauriDesktop,
  launchDesktopApp,
  openExternalUrl,
  sendNativeNotification,
  uninstallDesktopApp,
} from "./services/platformService";
import { compareVersions, getAvailableUpdate } from "./services/updateService";
import { Titlebar, type ActivePageMode } from "./components/Titlebar";
import {
  Toolbar,
  type LauncherViewMode,
  type SortOption,
} from "./components/Toolbar";
import { AppGridView } from "./components/AppGridView";
import { AppTableView } from "./components/AppTableView";
import { ShowcaseView } from "./components/ShowcaseView";
import { AppDetailDrawer } from "./components/AppDetailDrawer";
import { FooterBar } from "./components/FooterBar";
import { SettingsModal } from "./components/SettingsModal";
import { UpdateBanner } from "./components/UpdateBanner";
import { ScanningSplash, type ScanPhase } from "./components/ScanningSplash";
import { TypeSearchOverlay } from "./components/TypeSearchOverlay";
import { WelcomeTour } from "./components/WelcomeTour";
import { useTranslation } from "react-i18next";
import { localizeApp } from "./i18n";
import { useIconPalettes } from "./services/iconColorService";

const GH_TOKEN_STORAGE_KEY = "gloria_launcher_gh_token";
const RUN_IN_TRAY_STORAGE_KEY = "gloria_launcher_run_in_tray";
const REMOVE_INSTALLERS_STORAGE_KEY = "gloria_launcher_remove_installers";
const TOUR_COMPLETED_STORAGE_KEY = "gloria_launcher_tour_completed_v1";
const NOTIFIED_UPDATES_STORAGE_KEY = "gloria_launcher_notified_updates_v1";
const SPLASH_MIN_MS = 900;
const SPLASH_CACHED_MIN_MS = 450;
const SPLASH_MAX_MS = 15000;
const TYPE_HUD_HIDE_MS = 1400;
const INSTALLED_POLL_MS = 5000;
const FAST_POLL_INTERVAL_MS = 1500;
const FAST_POLL_DURATION_MS = 60_000;
const CATALOG_POLL_MS = 5 * 60 * 1000;
const CATALOG_FOCUS_STALE_MS = 2 * 60 * 1000;

function installedMapsEqual(
  a: Record<string, InstalledAppRecord>,
  b: Record<string, InstalledAppRecord>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    const ra = a[k];
    const rb = b[k];
    if (
      !ra ||
      !rb ||
      ra.version !== rb.version ||
      ra.executablePath !== rb.executablePath ||
      ra.source !== rb.source ||
      ra.uninstallCommand !== rb.uninstallCommand
    ) {
      return false;
    }
  }
  return true;
}

export const App: React.FC = () => {
  const [catalogApps, setApps] = useState<GloriaAppEntry[]>(() => {
    return getCachedSyncedApps()?.apps || [];
  });
  const [installedMap, setInstalledMap] = useState<
    Record<string, InstalledAppRecord>
  >({});
  const [activeMode, setActiveMode] = useState<ActivePageMode>("launcher");
  const [viewMode, setViewMode] = useState<LauncherViewMode>("grid");
  const [sortBy, setSortBy] = useState<SortOption>("updated-desc");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<AppCategory | "ALL">(
    "ALL"
  );
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [drawerApp, setDrawerApp] = useState<GloriaAppEntry | null>(null);
  const [downloadingMap, setDownloadingMap] = useState<
    Record<string, DownloadProgressPayload>
  >({});
  const [pendingInstallMap, setPendingInstallMap] = useState<
    Record<string, PendingInstallState>
  >({});
  const [checkedAt, setCheckedAt] = useState<Date>(() => {
    return getCachedSyncedApps()?.checkedAt || new Date();
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(true);
  const [scanPhase, setScanPhase] = useState<ScanPhase>("catalog");
  const [splashMounted, setSplashMounted] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<AppUpdateNotification[]>([]);
  const [typeHudVisible, setTypeHudVisible] = useState<boolean>(false);
  const [typeHudPulse, setTypeHudPulse] = useState<number>(0);
  const [githubToken, setGithubToken] = useState<string>(() => {
    try {
      return localStorage.getItem(GH_TOKEN_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [runInTray, setRunInTray] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(RUN_IN_TRAY_STORAGE_KEY);
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const [removeInstallers, setRemoveInstallers] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(REMOVE_INSTALLERS_STORAGE_KEY);
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });

  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const appIds = useMemo(() => catalogApps.map((app) => app.id), [catalogApps]);
  const iconPalettes = useIconPalettes(appIds);
  const apps = useMemo(
    () =>
      catalogApps.map((app) => {
        const localized = localizeApp(app, language);
        // Match the accent to the app's real icon (e.g. gold for Lyra).
        const palette = iconPalettes[app.id];
        return palette
          ? { ...localized, accentColor: palette.accent, surfaceTint: palette.tint }
          : localized;
      }),
    [catalogApps, language, iconPalettes]
  );
  const drawerAppView = useMemo(
    () =>
      drawerApp
        ? apps.find((app) => app.id === drawerApp.id) ?? drawerApp
        : null,
    [apps, drawerApp]
  );
  const isDesktop = isTauriDesktop();

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const catalogAppsRef = useRef<GloriaAppEntry[]>(catalogApps);
  catalogAppsRef.current = catalogApps;
  const drawerAppRef = useRef<GloriaAppEntry | null>(drawerApp);
  drawerAppRef.current = drawerApp;
  const lastCatalogSyncRef = useRef<number>(0);
  const lastInstalledScanRef = useRef<number>(0);
  const fastPollTimerRef = useRef<number | undefined>(undefined);
  const fastPollStopRef = useRef<number | undefined>(undefined);
  const bgCatalogSyncingRef = useRef<boolean>(false);
  const typeHudTimerRef = useRef<number | undefined>(undefined);
  const notifiedUpdatesRef = useRef<Record<string, string>>((() => {
    try {
      const raw = localStorage.getItem(NOTIFIED_UPDATES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  })());
  const tourCheckedRef = useRef<boolean>(false);

  const rescanInstalled = useCallback(async () => {
    if (!isDesktop) return;
    const currentApps = catalogAppsRef.current;
    if (currentApps.length === 0) return;
    lastInstalledScanRef.current = Date.now();
    const freshMap = await getInstalledAppsMap(currentApps);
    setInstalledMap((prev) =>
      installedMapsEqual(prev, freshMap) ? prev : freshMap
    );
  }, [isDesktop]);

  const startFastRescanBurst = useCallback(() => {
    if (!isDesktop) return;
    window.clearInterval(fastPollTimerRef.current);
    window.clearTimeout(fastPollStopRef.current);
    fastPollTimerRef.current = window.setInterval(() => {
      void rescanInstalled();
    }, FAST_POLL_INTERVAL_MS);
    fastPollStopRef.current = window.setTimeout(() => {
      window.clearInterval(fastPollTimerRef.current);
      fastPollTimerRef.current = undefined;
    }, FAST_POLL_DURATION_MS);
  }, [isDesktop, rescanInstalled]);

  useEffect(() => {
    return () => {
      window.clearInterval(fastPollTimerRef.current);
      window.clearTimeout(fastPollStopRef.current);
    };
  }, []);

  const loadData = useCallback(
    async (force = false, silent = false) => {
      if (silent) {
        if (bgCatalogSyncingRef.current) return;
        bgCatalogSyncingRef.current = true;
      } else {
        setIsSyncing(true);
      }
      try {
        const { apps: syncedApps, checkedAt: syncedTime } =
          await syncCatalogWithGitHub({ force, githubToken });
        lastCatalogSyncRef.current = Date.now();
        if (!silent) {
          setScanPhase((p) => (p === "catalog" ? "installed" : p));
        }
        const instMap = await getInstalledAppsMap(syncedApps);
        lastInstalledScanRef.current = Date.now();
        setApps(syncedApps);
        setCheckedAt(syncedTime);
        setInstalledMap((prev) =>
          installedMapsEqual(prev, instMap) ? prev : instMap
        );
      } finally {
        if (silent) {
          bgCatalogSyncingRef.current = false;
        } else {
          setIsSyncing(false);
        }
      }
    },
    [githubToken]
  );

  // Smart stale-while-revalidate startup:
  // If we already have a cached catalog, detect installed apps right away and
  // dismiss the splash quickly while refreshing the catalog in the background.
  // Only block the splash on network sync when starting with an empty cache.
  useEffect(() => {
    const started = Date.now();
    let hideTimer: number | undefined;
    const cached = getCachedSyncedApps();
    const hasCachedApps = Boolean(cached && cached.apps.length > 0);
    const minMs = hasCachedApps ? SPLASH_CACHED_MIN_MS : SPLASH_MIN_MS;

    const finish = () => {
      const wait = Math.max(0, minMs - (Date.now() - started));
      hideTimer = window.setTimeout(() => setScanPhase("done"), wait);
    };
    const cap = window.setTimeout(() => setScanPhase("done"), SPLASH_MAX_MS);

    if (hasCachedApps && cached) {
      setScanPhase("installed");
      getInstalledAppsMap(cached.apps)
        .then((instMap) => {
          lastInstalledScanRef.current = Date.now();
          setInstalledMap((prev) =>
            installedMapsEqual(prev, instMap) ? prev : instMap
          );
        })
        .finally(() => {
          setIsSyncing(false);
          finish();
          void loadData(true, true);
        });
    } else {
      loadData(true).finally(finish);
    }

    return () => {
      window.clearTimeout(cap);
      window.clearTimeout(hideTimer);
    };
  }, [loadData]);

  // Keep the splash mounted while it fades out.
  useEffect(() => {
    if (scanPhase !== "done") return;
    const timer = window.setTimeout(() => setSplashMounted(false), 320);
    return () => window.clearTimeout(timer);
  }, [scanPhase]);

  // Show the Welcome Tour once on first launch after the splash finishes.
  useEffect(() => {
    if (splashMounted || tourCheckedRef.current) return;
    tourCheckedRef.current = true;
    try {
      if (localStorage.getItem(TOUR_COMPLETED_STORAGE_KEY) !== "1") {
        const timer = window.setTimeout(() => setTourOpen(true), 240);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignore storage issues
    }
  }, [splashMounted]);

  const handleCompleteTour = useCallback(() => {
    setTourOpen(false);
    try {
      localStorage.setItem(TOUR_COMPLETED_STORAGE_KEY, "1");
    } catch {
      // Ignore
    }
  }, []);

  // Apply the tray setting on launch, and again when it or the language changes
  // so the tray menu stays translated.
  useEffect(() => {
    if (!isDesktop) return;
    configureTray(runInTray, { show: t("tray.show"), quit: t("tray.quit") });
  }, [isDesktop, runInTray, t, language]);

  const handleRunInTrayChange = (enabled: boolean) => {
    setRunInTray(enabled);
    try {
      localStorage.setItem(RUN_IN_TRAY_STORAGE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore
    }
  };

  const handleRemoveInstallersChange = (enabled: boolean) => {
    setRemoveInstallers(enabled);
    try {
      localStorage.setItem(REMOVE_INSTALLERS_STORAGE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore
    }
  };

  // Keep installed status, versions, and uninstallation status live:
  // 1) Poll Windows installed apps every few seconds while visible.
  // 2) Re-check immediately on window focus, visibility change, or tray restore.
  // 3) Clear stale card selection on minimize/blur/restore so nothing looks stuck.
  // 4) Periodically refresh remote catalog versions in the background on desktop.
  useEffect(() => {
    if (!isDesktop) return;

    const clearStaleSelection = () => {
      if (!drawerAppRef.current) {
        setSelectedAppId(null);
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    };

    const handleWake = () => {
      if (document.visibilityState === "hidden") {
        clearStaleSelection();
        return;
      }
      clearStaleSelection();
      const now = Date.now();
      if (now - lastInstalledScanRef.current >= 500) {
        void rescanInstalled();
      }
      if (now - lastCatalogSyncRef.current >= CATALOG_FOCUS_STALE_MS) {
        void loadData(true, true);
      }
    };

    const installedTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void rescanInstalled();
      }
    }, INSTALLED_POLL_MS);

    const catalogTimer = window.setInterval(() => {
      void loadData(true, true);
    }, CATALOG_POLL_MS);

    window.addEventListener("focus", handleWake);
    window.addEventListener("blur", clearStaleSelection);
    document.addEventListener("visibilitychange", handleWake);

    let unlistenShown: (() => void) | undefined;
    import("@tauri-apps/api/event")
      .then(({ listen }) => listen("launcher-shown", handleWake))
      .then((unlisten) => {
        unlistenShown = unlisten;
      })
      .catch(() => {});

    return () => {
      window.clearInterval(installedTimer);
      window.clearInterval(catalogTimer);
      window.removeEventListener("focus", handleWake);
      window.removeEventListener("blur", clearStaleSelection);
      document.removeEventListener("visibilitychange", handleWake);
      unlistenShown?.();
    };
  }, [isDesktop, rescanInstalled, loadData]);

  // Listen to Tauri download progress & installer-finished events in Desktop runtime
  useEffect(() => {
    if (!isDesktop) return;
    let unlistenProgress: (() => void) | undefined;
    let unlistenFinished: (() => void) | undefined;

    import("@tauri-apps/api/event")
      .then(async ({ listen }) => {
        unlistenProgress = await listen<DownloadProgressPayload>(
          "download-progress",
          (event) => {
            const payload = event.payload;
            setDownloadingMap((prev) => ({
              ...prev,
              [payload.appId]: payload,
            }));
          }
        );
        unlistenFinished = await listen<{ appId: string }>(
          "installer-finished",
          (event) => {
            const finishedId = event.payload?.appId;
            if (!finishedId) return;
            setPendingInstallMap((prev) => {
              if (!prev[finishedId]) return prev;
              const next = { ...prev };
              delete next[finishedId];
              return next;
            });
            void rescanInstalled();
            startFastRescanBurst();
          }
        );
      })
      .catch(() => {
        // Ignore if not in Tauri context
      });

    return () => {
      unlistenProgress?.();
      unlistenFinished?.();
    };
  }, [isDesktop, rescanInstalled, startFastRescanBurst]);

  // Unlock pendingInstallMap automatically as soon as the new version is detected
  useEffect(() => {
    setPendingInstallMap((prev) => {
      const ids = Object.keys(prev);
      if (ids.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const appId of ids) {
        const pending = prev[appId];
        const installed = installedMap[appId];
        if (!pending || !installed) continue;
        if (
          pending.mode === "install" ||
          compareVersions(installed.version, pending.targetVersion) >= 0
        ) {
          delete next[appId];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [installedMap]);

  // Detect newly available app updates and trigger in-app + Windows notifications
  useEffect(() => {
    if (!isDesktop || apps.length === 0) return;

    const activeUpdateIds = new Set<string>();
    const newlyFound: AppUpdateNotification[] = [];

    for (const app of apps) {
      const installed = installedMap[app.id];
      if (!installed) continue;
      const latestVersion = getAvailableUpdate(app, installed);
      if (!latestVersion) continue;

      activeUpdateIds.add(app.id);
      if (notifiedUpdatesRef.current[app.id] !== latestVersion) {
        notifiedUpdatesRef.current[app.id] = latestVersion;
        newlyFound.push({
          id: `${app.id}@${latestVersion}`,
          appId: app.id,
          appName: app.displayName,
          iconKey: app.iconKey,
          accentColor: app.accentColor,
          currentVersion: installed.version.replace(/^v/i, ""),
          latestVersion: latestVersion.replace(/^v/i, ""),
          detectedAt: Date.now(),
          read: false,
        });
      }
    }

    // Prune resolved notifications & prepend newly discovered ones
    setNotifications((prev) => {
      const kept = prev.filter((n) => activeUpdateIds.has(n.appId));
      if (newlyFound.length === 0) {
        return kept.length === prev.length ? prev : kept;
      }
      const newIds = new Set(newlyFound.map((n) => n.appId));
      return [...newlyFound, ...kept.filter((n) => !newIds.has(n.appId))];
    });

    if (newlyFound.length > 0) {
      try {
        localStorage.setItem(
          NOTIFIED_UPDATES_STORAGE_KEY,
          JSON.stringify(notifiedUpdatesRef.current)
        );
      } catch {
        // Ignore quota errors
      }

      if (newlyFound.length === 1 && newlyFound[0]) {
        const item = newlyFound[0];
        const title = t("notifications.updateAvailableTitle", {
          name: item.appName,
        });
        const body = t("notifications.updateAvailableBody", {
          latest: item.latestVersion,
          current: item.currentVersion,
        });
        showToast(`${title} · v${item.latestVersion}`);
        void sendNativeNotification(title, body);
      } else {
        const names = newlyFound
          .slice(0, 3)
          .map((n) => n.appName)
          .join(", ");
        const title = t("notifications.multipleUpdatesTitle", {
          count: newlyFound.length,
        });
        const body = t("notifications.multipleUpdatesBody", { names });
        showToast(title);
        void sendNativeNotification(title, body);
      }
    }
  }, [apps, installedMap, isDesktop, showToast, t]);

  // Global type-to-search: typing any printable key filters apps & shows centered HUD
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      );
    };

    const flashHud = () => {
      setTypeHudVisible(true);
      setTypeHudPulse((p) => p + 1);
      window.clearTimeout(typeHudTimerRef.current);
      typeHudTimerRef.current = window.setTimeout(() => {
        setTypeHudVisible(false);
      }, TYPE_HUD_HIDE_MS);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        activeMode !== "launcher" ||
        settingsOpen ||
        drawerApp ||
        tourOpen ||
        splashMounted
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditable(e.target)) return;

      if (e.key === "Escape") {
        if (searchQuery) {
          e.preventDefault();
          setSearchQuery("");
          setTypeHudVisible(false);
          window.clearTimeout(typeHudTimerRef.current);
        }
        return;
      }

      if (e.key === "Backspace") {
        if (searchQuery) {
          e.preventDefault();
          const next = searchQuery.slice(0, -1);
          setSearchQuery(next);
          if (next) {
            flashHud();
          } else {
            setTypeHudVisible(false);
            window.clearTimeout(typeHudTimerRef.current);
          }
        }
        return;
      }

      if (e.key.length === 1) {
        if (e.key === " " && !searchQuery) return;
        e.preventDefault();
        setSearchQuery((prev) => prev + e.key);
        flashHud();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeMode, settingsOpen, drawerApp, tourOpen, splashMounted, searchQuery]);

  useEffect(() => {
    return () => {
      window.clearTimeout(typeHudTimerRef.current);
    };
  }, []);

  const handleInstallSpecificAsset = async (
    app: GloriaAppEntry,
    asset: ReleaseAssetInfo,
    version: string
  ) => {
    if (!isDesktop) {
      await openExternalUrl(asset.browserDownloadUrl);
      return;
    }

    if (downloadingMap[app.id] || pendingInstallMap[app.id]) {
      return;
    }

    const isUpdate = Boolean(installedMap[app.id]);

    setDownloadingMap((prev) => ({
      ...prev,
      [app.id]: {
        appId: app.id,
        downloadedBytes: 0,
        totalBytes: asset.size || 100,
        percent: 5,
        status: "Downloading...",
      },
    }));

    try {
      const record = await installDesktopAppRelease({
        appId: app.id,
        version,
        downloadUrl: asset.browserDownloadUrl,
        fileName: asset.name,
        removeInstaller: removeInstallers,
      });
      if (record) {
        setInstalledMap((prev) => ({
          ...prev,
          [app.id]: record,
        }));
      }
      // If an external installer is running asynchronously, lock the button as
      // "Updating..." / "Installing..." until the installer exits or the new
      // version is detected so the user cannot accidentally download twice.
      if (!record || record.source === "system") {
        setPendingInstallMap((prev) => ({
          ...prev,
          [app.id]: {
            mode: isUpdate ? "update" : "install",
            targetVersion: version,
            startedAt: Date.now(),
          },
        }));
      }
      startFastRescanBurst();
      showToast(t("toast.installStarted", { name: app.displayName, version }));
    } catch (err) {
      setPendingInstallMap((prev) => {
        if (!prev[app.id]) return prev;
        const next = { ...prev };
        delete next[app.id];
        return next;
      });
      showToast(
        t("toast.installFailed", { name: app.displayName, error: err instanceof Error ? err.message : String(err) })
      );
    } finally {
      setDownloadingMap((prev) => {
        const next = { ...prev };
        delete next[app.id];
        return next;
      });
    }
  };

  /** Downloads the latest release installer and runs it (install or update). */
  const installLatestRelease = async (app: GloriaAppEntry) => {
    // Use already-synced release assets if present, otherwise fetch latest release
    let assets = app.releaseAssets;
    let releaseVersion = app.releaseTag || app.version;

    if (!assets || assets.length === 0) {
      const rel = await fetchAppReleaseInfo(app.id, githubToken);
      assets = rel?.assets;
      releaseVersion = rel?.version || releaseVersion;
    }

    const preferredAsset = pickPreferredReleaseAsset(assets || []);

    if (preferredAsset) {
      await handleInstallSpecificAsset(app, preferredAsset, releaseVersion);
    } else {
      // Open the detail drawer so user can inspect README, locate local .exe, or open repo
      setDrawerApp(app);
    }
  };

  const handleUpdate = async (app: GloriaAppEntry) => {
    if (!isDesktop) return;
    if (downloadingMap[app.id] || pendingInstallMap[app.id]) return;
    await installLatestRelease(app);
  };

  const handlePrimaryAction = async (
    app: GloriaAppEntry,
    isInstalled: boolean
  ) => {
    if (isDesktop) {
      if (isInstalled) {
        try {
          await launchDesktopApp(app.id);
          showToast(t("toast.launched", { name: app.displayName }));
        } catch (err) {
          showToast(
            t("toast.launchFailed", { name: app.displayName, error: err instanceof Error ? err.message : String(err) })
          );
          setSelectedAppId(app.id);
          setDrawerApp(app);
        }
        return;
      }

      if (downloadingMap[app.id] || pendingInstallMap[app.id]) return;
      await installLatestRelease(app);
      return;
    }

    // WEB MODE (GitHub Pages): nothing is ever "installed" here, so Install
    // downloads the Windows installer, or opens the app's own page (store,
    // marketplace, site) when there is no installer.
    const asset = pickPreferredReleaseAsset(app.releaseAssets || []);
    if (asset) {
      await openExternalUrl(asset.browserDownloadUrl);
    } else if (app.webUrl) {
      await openExternalUrl(app.webUrl);
    } else {
      setDrawerApp(app);
    }
  };

  const handleUninstall = async (app: GloriaAppEntry) => {
    if (!isDesktop || !installedMap[app.id]) return;
    try {
      const removedImmediately = await uninstallDesktopApp(app.id);
      if (removedImmediately) {
        setInstalledMap((prev) => {
          const next = { ...prev };
          delete next[app.id];
          return next;
        });
        showToast(t("toast.uninstalled", { name: app.displayName }));
      } else {
        // System uninstaller runs asynchronously; fast-poll until it completes.
        startFastRescanBurst();
      }
    } catch (err) {
      showToast(t("toast.uninstallError", { error: err instanceof Error ? err.message : String(err) }));
    }
  };

  const handleSaveToken = (token: string) => {
    setGithubToken(token);
    try {
      localStorage.setItem(GH_TOKEN_STORAGE_KEY, token);
    } catch {
      // Ignore
    }
    loadData(true);
  };

  const handleRescan = async () => {
    const freshMap = await getInstalledAppsMap(apps);
    setInstalledMap(freshMap);
    showToast(t("toast.rescanned"));
  };

  // Filter & Sort logic
  const { installedApps, availableApps } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = apps.filter((app) => {
      if (selectedCategory !== "ALL" && app.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        app.displayName.toLowerCase().includes(q) ||
        app.subtitle.toLowerCase().includes(q) ||
        app.tagline.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q) ||
        app.techStack.some((t) => t.toLowerCase().includes(q))
      );
    });

    const sorter = (a: GloriaAppEntry, b: GloriaAppEntry) => {
      if (sortBy === "name-asc") {
        return a.displayName.localeCompare(b.displayName);
      }
      if (sortBy === "updated-desc") {
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      }
      if (sortBy === "category") {
        return (
          a.category.localeCompare(b.category) ||
          a.displayName.localeCompare(b.displayName)
        );
      }
      return a.displayName.localeCompare(b.displayName);
    };

    const inst: GloriaAppEntry[] = [];
    const avail: GloriaAppEntry[] = [];

    for (const app of filtered) {
      if (installedMap[app.id]) {
        inst.push(app);
      } else {
        avail.push(app);
      }
    }

    inst.sort(sorter);
    avail.sort(sorter);

    return { installedApps: inst, availableApps: avail };
  }, [apps, installedMap, searchQuery, selectedCategory, sortBy]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0b0c] text-[#f2f1ee] overflow-hidden select-none">
      {/* Top Bar */}
      <Titlebar
        activeMode={activeMode}
        onChangeMode={setActiveMode}
        onOpenSettings={() => setSettingsOpen(true)}
        totalAppsCount={apps.length}
        installedCount={Object.keys(installedMap).length}
        notifications={notifications}
        downloadingMap={downloadingMap}
        pendingInstallMap={pendingInstallMap}
        onUpdateFromNotification={(appId) => {
          const target = apps.find((a) => a.id === appId);
          if (target) void handleUpdate(target);
        }}
        onInspectFromNotification={(appId) => {
          const target = apps.find((a) => a.id === appId);
          if (target) {
            setSelectedAppId(target.id);
            setDrawerApp(target);
          }
        }}
        onMarkAllNotificationsRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearNotifications={() => setNotifications([])}
      />
      <UpdateBanner onError={showToast} />

      {/* Main Content Area */}
      {activeMode === "launcher" ? (
        <>
          <Toolbar
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            sortBy={sortBy}
            onChangeSortBy={setSortBy}
            searchQuery={searchQuery}
            onChangeSearchQuery={setSearchQuery}
            selectedCategory={selectedCategory}
            onChangeCategory={setSelectedCategory}
            isSyncing={isSyncing}
            onRefresh={() => loadData(true)}
          />

          {/* Clicking anywhere that isn't an app card clears the selection */}
          <div
            className="flex-1 min-h-0 flex flex-col"
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest("[data-app-card]")) {
                setSelectedAppId(null);
              }
            }}
          >
          {viewMode === "grid" ? (
            <AppGridView
              installedApps={installedApps}
              availableApps={availableApps}
              installedMap={installedMap}
              activeAppId={selectedAppId}
              downloadingMap={downloadingMap}
              pendingInstallMap={pendingInstallMap}
              isSyncing={isSyncing}
              isCatalogEmpty={apps.length === 0}
              onSelectApp={(app) => {
                setSelectedAppId(app.id);
                setDrawerApp(app);
              }}
              onPrimaryAction={handlePrimaryAction}
              onUpdate={handleUpdate}
              onUninstall={handleUninstall}
              onOpenDetails={(app) => {
                setSelectedAppId(app.id);
                setDrawerApp(app);
              }}
            />
          ) : (
            <AppTableView
              installedApps={installedApps}
              availableApps={availableApps}
              installedMap={installedMap}
              activeAppId={selectedAppId}
              downloadingMap={downloadingMap}
              pendingInstallMap={pendingInstallMap}
              isSyncing={isSyncing}
              isCatalogEmpty={apps.length === 0}
              sortBy={sortBy}
              onChangeSortBy={setSortBy}
              onSelectApp={(app) => {
                setSelectedAppId(app.id);
                setDrawerApp(app);
              }}
              onPrimaryAction={handlePrimaryAction}
              onUpdate={handleUpdate}
              onUninstall={handleUninstall}
              onOpenDetails={(app) => {
                setSelectedAppId(app.id);
                setDrawerApp(app);
              }}
            />
          )}
          </div>
        </>
      ) : (
        <ShowcaseView
          apps={apps}
          installedMap={installedMap}
          onSwitchToLauncher={() => setActiveMode("launcher")}
          onInspectApp={(app) => {
            setSelectedAppId(app.id);
            setDrawerApp(app);
          }}
          onPrimaryAction={handlePrimaryAction}
        />
      )}

      {/* Bottom Status Bar */}
      <FooterBar
        checkedAt={checkedAt}
        isSyncing={isSyncing}
        totalApps={apps.length}
        installedCount={Object.keys(installedMap).length}
      />

      {/* Slide-over App Inspector Drawer */}
      <AppDetailDrawer
        app={drawerAppView}
        installedRecord={drawerApp ? installedMap[drawerApp.id] : undefined}
        downloadProgress={drawerApp ? downloadingMap[drawerApp.id] : undefined}
        pendingInstall={drawerApp ? pendingInstallMap[drawerApp.id] : undefined}
        githubToken={githubToken}
        onClose={() => {
          setDrawerApp(null);
          setSelectedAppId(null);
        }}
        onPrimaryAction={handlePrimaryAction}
        onUpdate={handleUpdate}
        onInstallSpecificAsset={handleInstallSpecificAsset}
        onUninstall={handleUninstall}
        onCustomExeBound={(record) => {
          setInstalledMap((prev) => ({
            ...prev,
            [record.appId]: record,
          }));
          showToast(
            t("toast.exeLinked", {
              name:
                apps.find((a) => a.id === record.appId)?.displayName ??
                record.appId,
            })
          );
        }}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        githubToken={githubToken}
        onSaveToken={handleSaveToken}
        onRescan={handleRescan}
        runInTray={runInTray}
        onRunInTrayChange={handleRunInTrayChange}
        removeInstallers={removeInstallers}
        onRemoveInstallersChange={handleRemoveInstallersChange}
        onReplayTour={() => {
          setActiveMode("launcher");
          setTourOpen(true);
        }}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Centered Type-to-Search Keystroke HUD */}
      <TypeSearchOverlay
        query={searchQuery}
        visible={typeHudVisible}
        matchCount={installedApps.length + availableApps.length}
        pulseKey={typeHudPulse}
      />

      {/* First-time Welcome Tour */}
      <WelcomeTour isOpen={tourOpen} onComplete={handleCompleteTour} />

      {/* Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-11 right-5 z-50 px-4 py-2.5 bg-[#141418] border border-[#32323e] shadow-xl flex items-center gap-2.5">
          <span className="w-2 h-2 bg-[#00f0ff] rounded-full" />
          <span className="font-mono-code text-[11px] tracking-[0.12em] text-[#f2f1ee] uppercase">
            {toastMessage}
          </span>
        </div>
      )}

      {splashMounted && (
        <ScanningSplash phase={scanPhase} leaving={scanPhase === "done"} />
      )}
    </div>
  );
};
export default App;
