export interface StageAudio {
  setEnabled(enabled: boolean): void;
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

function audioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const candidate = window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  return candidate;
}

export function createStageAudio(): StageAudio {
  let context: AudioContext | null = null;
  let enabled = false;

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
      enabled = nextEnabled;
      if (!enabled && context?.state === "running") {
        void context.suspend();
      }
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
      if (context && context.state !== "closed") {
        void context.close();
      }
      context = null;
    },
  };
}
