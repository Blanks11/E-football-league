import React, { useEffect, useState } from "react";

export default function PwaInstallWidget({ isAdmin = false }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    if (isStandalone) {
      setInstalled(true);
      return;
    }

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const onAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowHelp(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (installed) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === "accepted") {
        setInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      setShowHelp((s) => !s);
    }
  };

  return (
    <div className={`efh-install-dock ${isAdmin ? "is-admin" : "is-public"}`}>
      <button
        type="button"
        className="efh-install-pill"
        onClick={handleInstallClick}
        aria-label="Install eFootball League Hub App"
      >
        <img src="/app-icon.png" alt="" className="efh-install-icon" />
        <span>{isAdmin ? "Install Admin App" : "Install App"}</span>
      </button>

      {showHelp && (
        <div className="efh-install-tip" role="status">
          <div className="efh-install-tip-head">
            <strong>Install on your device</strong>
            <button type="button" onClick={() => setShowHelp(false)} aria-label="Close">
              ✕
            </button>
          </div>
          <p>
            Open your browser menu (<b>⋮</b> in Chrome or <b>Share</b> in Safari) and tap{" "}
            <b>Install app</b> or <b>Add to Home Screen</b> for instant {isAdmin ? "Admin" : "League"} access.
          </p>
        </div>
      )}
    </div>
  );
}
