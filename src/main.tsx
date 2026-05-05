import { createRoot } from "react-dom/client";
import React, { Component, ReactNode } from "react";
import { reportClientErrorLazy } from "@/lib/utils/runtimeModules";
import {
  attemptDynamicImportRecovery,
  clearDynamicImportRecovery,
  recoverFromForcedSiteReset,
  recoverFromPublishedBuildChange,
  resetKnobbShellRuntime,
} from "@/lib/utils/dynamicImportRecovery";
import { installNativeContextMenuBlocker } from "@/lib/audio/nativeContextMenu";
import { scheduleBackgroundTask } from "@/lib/utils/performanceProfile";
import { preloadRouteModule } from "@/lib/navigation/routePreload";
import "./index.css";

let appModulePromise: Promise<typeof import("./App")> | null = null;
const FORCED_SITE_RESET_VERSION = "2026-04-04-site-reset-1";

function reportAppBootFailure(error: unknown) {
  if (typeof window === "undefined") return;
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "Knobb failed to finish loading.";
  window.__KNOBB_REPORT_BOOT_FAILURE__?.(message);
}

function preloadAppModule() {
  if (!appModulePromise) {
    appModulePromise = import("./App");
  }

  return appModulePromise;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (attemptDynamicImportRecovery(error)) {
      this.setState({ error: null });
      return;
    }

    console.error("React render error:", error, info);
    void reportClientErrorLazy(error, "react_render_error", {
      componentStack: info.componentStack || "",
    });
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
          <div className="max-w-xl w-full border border-white/15 bg-black/80 p-5">
            <h1 className="text-lg font-semibold">Knobb failed to render</h1>
            <pre className="mt-3 text-xs text-red-300 whitespace-pre-wrap break-words">
              {this.state.error.message}
            </pre>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Missing #root element");
}

const root = createRoot(rootElement);
installNativeContextMenuBlocker();

async function renderApp() {
  const { default: App } = await preloadAppModule();

  root.render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}

async function prepareRuntimeShell() {
  if (typeof window === "undefined") return;

  if (import.meta.env.PROD) {
    const didForceSiteReset = await recoverFromForcedSiteReset(FORCED_SITE_RESET_VERSION, window);
    if (didForceSiteReset) {
      return true;
    }

    const didRecoverPublishedRuntime = await recoverFromPublishedBuildChange(import.meta.url, window);
    if (didRecoverPublishedRuntime) {
      return true;
    }
  }

  if (import.meta.env.DEV) {
    await resetKnobbShellRuntime(window);
  }

  return false;
}

window.addEventListener("error", (event) => {
  if (attemptDynamicImportRecovery(event.error || event.message)) {
    event.preventDefault();
    return;
  }

  console.error("Window error:", event.error || event.message);
  void reportClientErrorLazy(event.error || event.message, "window_error", {
    filename: event.filename || "",
    lineno: event.lineno || 0,
    colno: event.colno || 0,
  });
});

window.addEventListener("unhandledrejection", (event) => {
  if (attemptDynamicImportRecovery(event.reason)) {
    event.preventDefault();
    return;
  }

  console.error("Unhandled promise rejection:", event.reason);
  void reportClientErrorLazy(event.reason, "unhandled_promise_rejection");
});

prepareRuntimeShell()
  .then(async (didRecoverPublishedRuntime) => {
    if (didRecoverPublishedRuntime) {
      return;
    }

    void preloadRouteModule(window.location.pathname).catch(() => undefined);
    await preloadAppModule();

    clearDynamicImportRecovery();
    await renderApp();

    scheduleBackgroundTask(() => {
      void import("@/lib/apple/appleBoxMotion")
        .then(({ installAppleBoxMotion }) => installAppleBoxMotion())
        .catch(() => undefined);

      if ("serviceWorker" in navigator && import.meta.env.PROD) {
        void navigator.serviceWorker
          .register("/sw.js", { updateViaCache: "none" })
          .then((registration) => registration.update().catch(() => undefined))
          .catch((error) => {
            console.error("Service worker registration failed:", error);
          });
      }

      if ("serviceWorker" in navigator && !import.meta.env.PROD) {
        void resetKnobbShellRuntime(window);
      }
    }, 1500);
  })
  .catch((error) => {
    if (attemptDynamicImportRecovery(error)) {
      return;
    }

    console.error("Failed to bootstrap app:", error);
    void reportClientErrorLazy(error, "app_bootstrap_failed");
    reportAppBootFailure(error);
    root.render(
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
        <div className="max-w-xl w-full border border-white/15 bg-black/80 p-5">
          <h1 className="text-lg font-semibold">Knobb failed to start</h1>
          <pre className="mt-3 text-xs text-red-300 whitespace-pre-wrap break-words">
            {String(error?.message || error)}
          </pre>
        </div>
      </div>
    );
  });
