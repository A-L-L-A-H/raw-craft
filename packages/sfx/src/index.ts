import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type SfxKind = 'click' | 'switch' | 'confirm' | 'portal' | 'pulse' | 'error';

interface SfxState {
  enabled: boolean;
  volume: number;
  toggleEnabled: () => void;
  setEnabled: (next: boolean) => void;
  setVolume: (vol: number) => void;
  play: (kind: SfxKind) => void;
}

const STORAGE_ENABLED_KEY = 'craft.sfx.enabled';
const STORAGE_VOLUME_KEY = 'craft.sfx.volume';

const SfxContext = createContext<SfxState | null>(null);

function readBoolStorage(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

function readNumStorage(key: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : fallback;
  } catch {
    return fallback;
  }
}

export function synthesizeSfx(ctx: AudioContext, kind: SfxKind, masterVolume: number): void {
  const now = ctx.currentTime;
  const vol = Math.max(0.01, Math.min(1, masterVolume)) * 0.16;

  const tone = (
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    delay = 0,
    gainScale = 1
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now + delay);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + duration);
    }
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.linearRampToValueAtTime(vol * gainScale, now + delay + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.01);
  };

  switch (kind) {
    case 'click':
      tone(680, 420, 0.045, 'triangle');
      break;
    case 'switch':
      tone(520, 760, 0.06, 'sine');
      break;
    case 'confirm':
      tone(523.25, 523.25, 0.08, 'triangle', 0, 0.9);
      tone(783.99, 783.99, 0.12, 'triangle', 0.065, 1.0);
      break;
    case 'portal':
      tone(320, 640, 0.14, 'sine', 0, 0.85);
      tone(480, 960, 0.16, 'triangle', 0.05, 0.55);
      break;
    case 'pulse':
      tone(440, 880, 0.11, 'sine', 0, 0.75);
      tone(660, 990, 0.12, 'sine', 0.07, 0.6);
      break;
    case 'error':
      tone(240, 150, 0.14, 'sawtooth', 0, 0.7);
      break;
  }
}

export function SfxProvider({ children }: { children: React.ReactNode }) {
  const [enabled, setEnabledState] = useState<boolean>(() => readBoolStorage(STORAGE_ENABLED_KEY, true));
  const [volume, setVolumeState] = useState<number>(() => readNumStorage(STORAGE_VOLUME_KEY, 0.65));
  const audioRef = useRef<AudioContext | null>(null);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    try {
      window.localStorage.setItem(STORAGE_ENABLED_KEY, String(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.min(1, Math.max(0, vol));
    setVolumeState(clamped);
    try {
      window.localStorage.setItem(STORAGE_VOLUME_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  }, []);

  const play = useCallback(
    (kind: SfxKind) => {
      if (!enabled || typeof window === 'undefined') return;
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        if (!audioRef.current) {
          audioRef.current = new AudioCtor();
        }
        if (audioRef.current.state === 'suspended') {
          void audioRef.current.resume();
        }
        synthesizeSfx(audioRef.current, kind, volume);
      } catch {
        // Ignore browser autoplay restrictions cleanly
      }
    },
    [enabled, volume]
  );

  const toggleEnabled = useCallback(() => {
    setEnabled(!enabled);
  }, [enabled, setEnabled]);

  useEffect(() => {
    return () => {
      if (audioRef.current && audioRef.current.state !== 'closed') {
        void audioRef.current.close().catch(() => {});
      }
    };
  }, []);

  const value = useMemo<SfxState>(
    () => ({ enabled, volume, toggleEnabled, setEnabled, setVolume, play }),
    [enabled, volume, toggleEnabled, setEnabled, setVolume, play]
  );

  return React.createElement(SfxContext.Provider, { value }, children);
}

export function useSfx(): SfxState {
  const ctx = useContext(SfxContext);
  if (!ctx) {
    return {
      enabled: false,
      volume: 0,
      toggleEnabled: () => {},
      setEnabled: () => {},
      setVolume: () => {},
      play: () => {},
    };
  }
  return ctx;
}
