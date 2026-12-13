import { useEffect, useRef, useState } from "react";
import type { SeasonId } from "../game/seasons";

interface SeasonalBgmProps {
  season: SeasonId;
}

type ScreenBgmId = "report" | "ending" | "gameover";
export type GameBgmId = SeasonId | ScreenBgmId;

const BGM_VOLUME = 0.34;
export const AUDIO_MUTED = "library-management-sim:muted";
const BGM_PREF_KEY = "library-management-sim.bgm.enabled.v1";
let sharedAudio: HTMLAudioElement | null = null;
let sharedFadeFrame: number | null = null;
let sharedTrackRequest = 0;

let baseVolume = 0;
let speaking = false;

const applyVolume = (level: number) => {
  baseVolume = level;
  if (sharedAudio) sharedAudio.volume = level * (speaking ? 0.45 : 1);
};

export const setSpeaking = (value: boolean) => {
  speaking = value;
  applyVolume(baseVolume);
};

const getSharedAudio = () => {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.loop = true;
    sharedAudio.preload = "auto";
    sharedAudio.volume = 0;
  }

  return sharedAudio;
};

const clearSharedFade = () => {
  if (sharedFadeFrame !== null) {
    window.cancelAnimationFrame(sharedFadeFrame);
    sharedFadeFrame = null;
  }
};

const fadeSharedAudio = (
  audio: HTMLAudioElement,
  targetVolume: number,
  duration = 700,
  onDone?: () => void,
) => {
  clearSharedFade();
  const startVolume = audio === sharedAudio ? baseVolume : audio.volume;
  const startedAt = window.performance.now();

  const step = (time: number) => {
    const progress = Math.max(0, Math.min(1, (time - startedAt) / duration));
    const nextVolume = startVolume + (targetVolume - startVolume) * progress;
    applyVolume(Math.max(0, Math.min(1, nextVolume)));

    if (progress < 1) {
      sharedFadeFrame = window.requestAnimationFrame(step);
      return;
    }

    sharedFadeFrame = null;
    onDone?.();
  };

  sharedFadeFrame = window.requestAnimationFrame(step);
};

const waitUntilPlayable = (audio: HTMLAudioElement) =>
  new Promise<void>((resolve, reject) => {
    if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
      resolve();
      return;
    }

    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("BGM loading timed out."));
    }, 5000);
    const cleanup = () => {
      window.clearTimeout(timeoutId);
      audio.removeEventListener("canplay", handleCanPlay);
      audio.removeEventListener("error", handleError);
    };
    const handleCanPlay = () => {
      cleanup();
      resolve();
    };
    const handleError = () => {
      cleanup();
      reject(new Error("BGM could not be loaded."));
    };

    audio.addEventListener("canplay", handleCanPlay, { once: true });
    audio.addEventListener("error", handleError, { once: true });
  });

const startPlayback = async (audio: HTMLAudioElement) => {
  try {
    await audio.play();
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== "AbortError") {
      throw error;
    }

    await waitUntilPlayable(audio);
    await audio.play();
  }
};

export interface TrackCallbacks {
  onStarted?: () => void;
  onBlocked?: () => void;
}

const switchSharedTrack = (
  trackId: string,
  trackUrl: string,
  fadeInDuration = 900,
  callbacks: TrackCallbacks = {},
) => {
  const audio = getSharedAudio();
  const request = ++sharedTrackRequest;

  const startTrack = async () => {
    if (request !== sharedTrackRequest) return;
    clearSharedFade();

    if (audio.dataset.track !== trackId) {
      audio.autoplay = true;
      audio.dataset.track = trackId;
      audio.src = trackUrl;
      audio.currentTime = 0;
      applyVolume(0);
    }

    try {
      await startPlayback(audio);
      if (request !== sharedTrackRequest) return;
      callbacks.onStarted?.();
      fadeSharedAudio(audio, BGM_VOLUME, fadeInDuration);
    } catch {
      if (request === sharedTrackRequest) callbacks.onBlocked?.();
    }
  };

  if (!audio.paused && audio.dataset.track !== trackId && audio.volume > 0) {
    fadeSharedAudio(audio, 0, 420, () => {
      void startTrack();
    });
    return;
  }

  void startTrack();
};

export const loadBgmPreference = () => {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(BGM_PREF_KEY) !== "off";
};

export const saveBgmPreference = (enabled: boolean) => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(BGM_PREF_KEY, enabled ? "on" : "off");
  if (!enabled) window.dispatchEvent(new Event(AUDIO_MUTED));
};

export const BgmPreferenceButton = () => {
  const [enabled, setEnabled] = useState(loadBgmPreference);

  const handleToggle = () => {
    const nextEnabled = !enabled;
    setEnabled(nextEnabled);
    saveBgmPreference(nextEnabled);
    if (!nextEnabled) stopSeasonalBgm();
  };

  return (
    <button
      type="button"
      className={`ghost-button bgm-button bgm-preference-button ${enabled ? "is-enabled" : ""}`}
      onClick={handleToggle}
      aria-pressed={enabled}
      title="オープニング以降のBGM・ボイスのON/OFF"
    >
      <span className="material-symbols-rounded" aria-hidden="true">{enabled ? "volume_up" : "volume_off"}</span>
      BGM <span className="bgm-state">{enabled ? "ON" : "OFF"}</span>
    </button>
  );
};

export const playAlbumBgmTrack = (
  track: GameBgmId,
  callbacks: TrackCallbacks = {},
  fadeInDuration = 700,
) => {
  const trackUrl = `${import.meta.env.BASE_URL}assets/bgm/${track}.mp3`;
  switchSharedTrack(`album:${track}`, trackUrl, fadeInDuration, callbacks);
};

export const playScreenBgm = (track: ScreenBgmId) => {
  if (!loadBgmPreference()) return;
  const trackUrl = `${import.meta.env.BASE_URL}assets/bgm/${track}.mp3`;
  switchSharedTrack(`screen:${track}`, trackUrl, 1000);
};

export const stopSeasonalBgm = () => {
  sharedTrackRequest += 1;
  if (!sharedAudio) return;

  clearSharedFade();
  sharedAudio.pause();
  applyVolume(0);
};

export const SeasonalBgm = ({ season }: SeasonalBgmProps) => {
  const [enabled, setEnabled] = useState(loadBgmPreference);
  const [needsGesture, setNeedsGesture] = useState(false);
  const mountedRef = useRef(true);
  const seasonUrl = `${import.meta.env.BASE_URL}assets/bgm/${season}.mp3`;
  const seasonTrackId = `season:${season}`;

  const playSeason = (fadeInDuration = 900) => {
    switchSharedTrack(seasonTrackId, seasonUrl, fadeInDuration, {
      onStarted: () => {
        if (mountedRef.current) setNeedsGesture(false);
      },
      onBlocked: () => {
        if (mountedRef.current) setNeedsGesture(true);
      },
    });
  };

  const stopBgm = () => {
    sharedTrackRequest += 1;
    if (!sharedAudio) return;

    fadeSharedAudio(sharedAudio, 0, 420, () => {
      sharedAudio?.pause();
    });
  };

  useEffect(() => {
    if (!enabled) {
      stopBgm();
      return;
    }

    playSeason();
  }, [enabled, seasonTrackId, seasonUrl]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleToggle = () => {
    if (enabled && !needsGesture) {
      saveBgmPreference(false);
      setEnabled(false);
      return;
    }

    saveBgmPreference(true);
    if (enabled) playSeason(500);
    else setEnabled(true);
  };

  const label = !enabled ? "OFF" : needsGesture ? "開始" : "ON";
  const icon = !enabled ? "volume_off" : needsGesture ? "play_circle" : "volume_up";

  return (
    <button
      type="button"
      className={`ghost-button bgm-button ${enabled && !needsGesture ? "is-playing" : ""}`}
      onClick={handleToggle}
      aria-pressed={enabled && !needsGesture}
      title={needsGesture ? "クリックするとBGMを再生します" : "BGM・ボイスのON/OFF"}
    >
      <span className="material-symbols-rounded" aria-hidden="true">{icon}</span>
      BGM <span className="bgm-state">{label}</span>
    </button>
  );
};
