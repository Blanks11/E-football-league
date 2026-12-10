import React, { useEffect, useRef, useState } from "react";

const TRACKS = [
  { id: 1, title: "Track 1", src: "/music-1.mp3" },
  { id: 2, title: "Track 2", src: "/music-2.mp3" },
  { id: 3, title: "Track 3", src: "/music-3.mp3" },
  { id: 4, title: "Track 4", src: "/music-4.mp3" },
  { id: 5, title: "Track 5", src: "/music-5.mp3" },
];

export default function BgMusicPlayer() {
  const audioRef = useRef(null);
  const rootRef = useRef(null);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [volume, setVolume] = useState(() => {
    try {
      const saved = localStorage.getItem("efh_bg_music_vol");
      return saved !== null ? Math.min(1, Math.max(0, Number(saved))) : 0.65;
    } catch {
      return 0.65;
    }
  });

  // Sync audio element volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
    try {
      localStorage.setItem("efh_bg_music_vol", String(volume));
    } catch {}
  }, [volume]);

  // Attempt background playback immediately or on first user gesture
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;

    let unlocked = false;
    const tryPlay = () => {
      if (unlocked) return;
      audio
        .play()
        .then(() => {
          unlocked = true;
          setIsPlaying(true);
          cleanup();
        })
        .catch(() => {});
    };

    const cleanup = () => {
      document.removeEventListener("pointerdown", tryPlay);
      document.removeEventListener("keydown", tryPlay);
    };

    tryPlay();
    document.addEventListener("pointerdown", tryPlay, { passive: true });
    document.addEventListener("keydown", tryPlay);

    return cleanup;
  }, []);

  // Load & play when trackIndex changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.src = TRACKS[trackIndex].src;
    audio.volume = volume;
    if (isPlaying) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [trackIndex]);

  // Close drawer when tapping outside
  useEffect(() => {
    if (!drawerOpen) return;
    const onOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setDrawerOpen(false);
      }
    };
    document.addEventListener("pointerdown", onOutside, { passive: true });
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [drawerOpen]);

  const handleToggleIcon = () => {
    const audio = audioRef.current;
    setDrawerOpen(true);
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handlePrev = () => {
    setIsPlaying(true);
    setTrackIndex((i) => (i - 1 + TRACKS.length) % TRACKS.length);
  };

  const handleNext = () => {
    setIsPlaying(true);
    setTrackIndex((i) => (i + 1) % TRACKS.length);
  };

  const currentTrack = TRACKS[trackIndex];

  return (
    <div className="efh-music-dock" ref={rootRef}>
      <audio
        ref={audioRef}
        src={currentTrack.src}
        preload="auto"
        onEnded={handleNext}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      <button
        type="button"
        className={`efh-music-fab ${isPlaying ? "is-playing" : "is-paused"}`}
        onClick={handleToggleIcon}
        aria-label={isPlaying ? "Pause background music" : "Play background music"}
        title={isPlaying ? "Pause music" : "Play music"}
      >
        <span className="efh-music-icon" aria-hidden="true">
          {isPlaying ? "♫" : "♪"}
        </span>
        <span className="efh-music-eq" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </button>

      {drawerOpen && (
        <div className="efh-music-drawer" role="region" aria-label="Music controls">
          <div className="efh-music-drawer-head">
            <span className="efh-music-track-pill">
              {currentTrack.title} · {trackIndex + 1}/{TRACKS.length}
            </span>
            <button
              type="button"
              className="efh-music-close"
              onClick={() => setDrawerOpen(false)}
              aria-label="Hide music controls"
            >
              ✕
            </button>
          </div>

          <div className="efh-music-nav-row">
            <button
              type="button"
              className="efh-music-step-btn"
              onClick={handlePrev}
              aria-label="Previous track"
            >
              ⏮ Prev
            </button>
            <button
              type="button"
              className="efh-music-play-pill"
              onClick={handleToggleIcon}
            >
              {isPlaying ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              className="efh-music-step-btn"
              onClick={handleNext}
              aria-label="Next track"
            >
              Next ⏭
            </button>
          </div>

          <label className="efh-music-vol-row">
            <span className="efh-music-vol-icon" aria-hidden="true">
              {volume === 0 ? "🔇" : volume < 0.5 ? "🔉" : "🔊"}
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Music volume"
              className="efh-music-slider"
            />
            <span className="efh-music-vol-pct">{Math.round(volume * 100)}%</span>
          </label>
        </div>
      )}
    </div>
  );
}
