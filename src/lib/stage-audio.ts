import type { CaseBlueprint } from "./schema";

export interface StageAudio {
  setEnabled(enabled: boolean): void;
  setAmbientTheme(theme: CaseBlueprint["theme"]): void;
  playClueSlip(): void;
  playContradictionStinger(): void;
  playPuzzleUnlock(): void;
  playVerdictCurtain(solved: boolean): void;
  dispose(): void;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type AudioContextConstructor = new () => AudioContext;
type AmbientTheme = CaseBlueprint["theme"];

type AmbientProfile = {
  filterType: BiquadFilterType;
  filterFrequency: number;
  filterQ: number;
  humFrequency: number;
  volume: number;
  noiseGain: number;
  humGain: number;
};

const AMBIENT_PROFILES: Record<AmbientTheme, AmbientProfile> = {
  maritime_noir: {
    filterType: "lowpass",
    filterFrequency: 520,
    filterQ: 0.7,
    humFrequency: 55,
    volume: 0.018,
    noiseGain: 0.8,
    humGain: 0.22,
  },
  gallery_noir: {
    filterType: "bandpass",
    filterFrequency: 760,
    filterQ: 0.45,
    humFrequency: 73.42,
    volume: 0.012,
    noiseGain: 0.55,
    humGain: 0.12,
  },
  train_noir: {
    filterType: "lowpass",
    filterFrequency: 180,
    filterQ: 0.9,
    humFrequency: 41.2,
    volume: 0.024,
    noiseGain: 0.95,
    humGain: 0.3,
  },
  custom_noir: {
    filterType: "bandpass",
    filterFrequency: 430,
    filterQ: 0.6,
    humFrequency: 65.41,
    volume: 0.014,
    noiseGain: 0.65,
    humGain: 0.16,
  },
};

type AmbientBed = {
  master: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
};

function audioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const candidate = window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  return candidate;
}

export function createStageAudio(): StageAudio {
  let context: AudioContext | null = null;
  let enabled = false;
  let ambientTheme: AmbientTheme | undefined;
  let ambient: AmbientBed | null = null;

  function getContext(): AudioContext | null {
    if (!enabled || prefersReducedMotion()) return null;
    const Constructor = audioContextConstructor();
    if (!Constructor) return null;
    context ??= new Constructor();
    if (context.state === "suspended") {
      void context.resume();
    }
    return context;
  }

  function stopAmbient() {
    const bed = ambient;
    if (!bed) return;
    ambient = null;
    const now = context?.currentTime ?? 0;
    bed.master.gain.cancelScheduledValues(now);
    bed.master.gain.setValueAtTime(0.0001, now);
    for (const source of bed.sources) {
      source.stop(now);
      source.disconnect();
    }
    for (const node of bed.nodes) node.disconnect();
  }

  function startAmbient() {
    if (!enabled || !ambientTheme || ambient) return;
    const audio = getContext();
    if (!audio) return;
    const profile = AMBIENT_PROFILES[ambientTheme];
    const master = audio.createGain();
    master.gain.setValueAtTime(0.0001, audio.currentTime);
    master.connect(audio.destination);

    const frameCount = Math.max(1, Math.floor(audio.sampleRate * 3));
    const buffer = audio.createBuffer(1, frameCount, audio.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < frameCount; index += 1) {
      channel[index] = Math.random() * 2 - 1;
    }

    const noiseSource = audio.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = profile.filterType;
    filter.frequency.value = profile.filterFrequency;
    filter.Q.value = profile.filterQ;
    const noiseGain = audio.createGain();
    noiseGain.gain.value = profile.noiseGain;
    noiseSource.connect(filter).connect(noiseGain).connect(master);

    const hum = audio.createOscillator();
    hum.type = "sine";
    hum.frequency.value = profile.humFrequency;
    const humGain = audio.createGain();
    humGain.gain.value = profile.humGain;
    hum.connect(humGain).connect(master);

    master.gain.exponentialRampToValueAtTime(profile.volume, audio.currentTime + 0.8);
    noiseSource.start();
    hum.start();
    ambient = {
      master,
      sources: [noiseSource, hum],
      nodes: [noiseSource, filter, noiseGain, hum, humGain, master],
    };
  }

  function tone(
    frequency: number,
    startOffset: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ) {
    const audio = getContext();
    if (!audio) return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime + startOffset;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  function noise(duration: number, frequency: number, volume: number) {
    const audio = getContext();
    if (!audio) return;
    const frameCount = Math.max(1, Math.floor(audio.sampleRate * duration));
    const buffer = audio.createBuffer(1, frameCount, audio.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < frameCount; index += 1) {
      channel[index] = Math.random() * 2 - 1;
    }
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start();
  }

  return {
    setEnabled(nextEnabled) {
      if (enabled === nextEnabled) {
        if (nextEnabled) startAmbient();
        return;
      }
      enabled = nextEnabled;
      if (enabled) {
        startAmbient();
      } else {
        stopAmbient();
        if (context?.state === "running") void context.suspend();
      }
    },
    setAmbientTheme(theme) {
      if (ambientTheme === theme && ambient) return;
      ambientTheme = theme;
      stopAmbient();
      startAmbient();
    },
    playClueSlip() {
      noise(0.09, 1800, 0.035);
    },
    playContradictionStinger() {
      tone(110, 0, 0.42, "sawtooth", 0.035);
      tone(130.81, 0.015, 0.42, "triangle", 0.045);
      tone(164.81, 0.03, 0.42, "triangle", 0.035);
      tone(246.94, 0.045, 0.38, "sine", 0.025);
    },
    playPuzzleUnlock() {
      tone(180, 0, 0.05, "square", 0.025);
      tone(240, 0.07, 0.06, "square", 0.02);
      tone(880, 0.12, 0.16, "sine", 0.035);
    },
    playVerdictCurtain(solved) {
      const chord = solved ? [261.63, 329.63, 392] : [220, 261.63, 329.63];
      chord.forEach((frequency, index) => tone(frequency, index * 0.025, 0.65, "triangle", 0.03));
    },
    dispose() {
      enabled = false;
      stopAmbient();
      if (context && context.state !== "closed") {
        void context.close();
      }
      context = null;
    },
  };
}
