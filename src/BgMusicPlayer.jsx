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
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [offset, setOffset] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("efh_music_pos") || "null");
      if (saved && typeof saved.x === "number" && typeof saved.y === "number") {
        return saved;
      }
    } catch {}
    return { x: 0, y: 0 };
  });
  const [isDragging, setIsDragging] = useState(false);

  const [volume, setVolume] = useState(() => {
    try {
      const saved = localStorage.getItem("efh_bg_music_vol");
      return saved !== null ? Math.min(1, Math.max(0, Number(saved))) : 0.65;
    } catch {
      return 0.65;
    }
  });

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
    try {
      localStorage.setItem("efh_bg_music_vol", String(volume));
    } catch {}
  }, [volume]);

  useEffect(() => {
    try {
      localStorage.setItem("efh_music_pos", JSON.stringify(offset));
    } catch {}
  }, [offset]);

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

  const togglePlay = () => {
    const audio = audioRef.current;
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

  const handleFabPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
    setIsDragging(true);
  };

  const handleFabPointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      dragRef.current.moved = true;
    }
    const maxW = typeof window !== "undefined" ? Math.max(120, window.innerWidth - 90) : 400;
    const maxH = typeof window !== "undefined" ? Math.max(160, window.innerHeight - 90) : 700;
    const nextX = Math.max(-maxW, Math.min(maxW, dragRef.current.originX + dx));
    const nextY = Math.max(-120, Math.min(maxH, dragRef.current.originY + dy));
    setOffset({ x: nextX, y: nextY });
  };

  const handleFabPointerUp = (e) => {
    if (!dragRef.current.active) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    setIsDragging(false);

    if (!wasMoved) {
      setDrawerOpen(true);
      togglePlay();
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
    <div
      className={`efh-music-dock ${isDragging ? "is-dragging" : ""}`}
      ref={rootRef}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
    >
      <audio
        ref={audioRef}
        src={currentTrack.src}
        preload="none"
        onEnded={handleNext}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      <button
        type="button"
        className={`efh-music-fab ${isPlaying ? "is-playing" : "is-paused"}`}
        onPointerDown={handleFabPointerDown}
        onPointerMove={handleFabPointerMove}
        onPointerUp={handleFabPointerUp}
        onPointerCancel={handleFabPointerUp}
        aria-label={isPlaying ? "Pause or move background music" : "Play or move background music"}
        title={isPlaying ? "Tap for controls · Drag to move" : "Tap to play & open controls · Drag to move"}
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
              onClick={togglePlay}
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
