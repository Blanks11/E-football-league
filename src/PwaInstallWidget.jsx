import React, { useEffect, useState } from "react";

// Shows once per page load. Nothing is stored.
let shownThisLoad = false;

export default function PwaInstallWidget({ isAdmin = false }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);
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
      setOpen(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    let timer;
    if (!shownThisLoad) {
      timer = setTimeout(() => {
        shownThisLoad = true;
        setOpen(true);
      }, 2500);
    }

    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (installed || !open) return null;

  const close = () => setOpen(false);

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === "accepted") setInstalled(true);
      setDeferredPrompt(null);
      close();
    } else {
      setShowHelp(true);
    }
  };

  return (
    <div className="efh-install-backdrop" role="presentation" onClick={close}>
      <div
        className="efh-install-popup"
        role="dialog"
        aria-label="Install app"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="efh-install-x" onClick={close} aria-label="Close">
          ✕
        </button>
        <img src="/app-icon.png" alt="" className="efh-install-popup-icon" />
        <h3>{isAdmin ? "Install the Admin app" : "Install the League app"}</h3>
        <p>Open it straight from your home screen, like a normal app.</p>
        {showHelp && (
          <p className="efh-install-help">
            Open your browser menu (<b>⋮</b> in Chrome or <b>Share</b> in Safari) and tap{" "}
            <b>Install app</b> or <b>Add to Home Screen</b>.
          </p>
        )}
        <div className="efh-install-actions">
          <button type="button" className="efh-install-go" onClick={handleInstall}>
            Install
          </button>
          <button type="button" className="efh-install-later" onClick={close}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
