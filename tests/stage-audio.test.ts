import { afterEach, describe, expect, it, vi } from "vitest";
import { createStageAudio, prefersReducedMotion } from "../src/lib/stage-audio";
import type { CaseBlueprint } from "../src/lib/schema";

class MockAudioParam {
  value = 0;
  setValueAtTime = vi.fn((value: number) => {
    this.value = value;
  });
  exponentialRampToValueAtTime = vi.fn((value: number) => {
    this.value = value;
  });
  cancelScheduledValues = vi.fn();
}

class MockAudioNode {
  connect = vi.fn((target: unknown) => target);
  disconnect = vi.fn();
}

class MockScheduledSource extends MockAudioNode {
  start = vi.fn();
  stop = vi.fn();
}

class MockOscillator extends MockScheduledSource {
  type = "sine";
  frequency = new MockAudioParam();
}

class MockBufferSource extends MockScheduledSource {
  buffer: unknown = null;
  loop = false;
}

class MockFilter extends MockAudioNode {
  type = "lowpass";
  frequency = new MockAudioParam();
  Q = new MockAudioParam();
}

class MockGain extends MockAudioNode {
  gain = new MockAudioParam();
}

const contexts: MockAudioContext[] = [];

class MockAudioContext {
  state: "suspended" | "running" | "closed" = "suspended";
  currentTime = 0;
  sampleRate = 44100;
  destination = {};
  oscillators: MockOscillator[] = [];
  sources: MockBufferSource[] = [];
  filters: MockFilter[] = [];
  gains: MockGain[] = [];

  constructor() {
    contexts.push(this);
  }

  resume = vi.fn(async () => {
    this.state = "running";
  });

  suspend = vi.fn(async () => {
    this.state = "suspended";
  });

  close = vi.fn(async () => {
    this.state = "closed";
  });

  createOscillator = vi.fn(() => {
    const oscillator = new MockOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  });

  createBufferSource = vi.fn(() => {
    const source = new MockBufferSource();
    this.sources.push(source);
    return source;
  });

  createBiquadFilter = vi.fn(() => {
    const filter = new MockFilter();
    this.filters.push(filter);
    return filter;
  });

  createGain = vi.fn(() => {
    const gain = new MockGain();
    this.gains.push(gain);
    return gain;
  });

  createBuffer = vi.fn(() => ({
    getChannelData: () => new Float32Array(256),
  }));
}

function installAudioContext(reducedMotion = false) {
  vi.stubGlobal("window", {
    AudioContext: MockAudioContext,
    matchMedia: vi.fn(() => ({ matches: reducedMotion })),
  });
}

describe("stage audio preferences", () => {
  afterEach(() => {
    contexts.length = 0;
    vi.unstubAllGlobals();
  });

  it("defaults to motion allowed when window is unavailable", () => {
    expect(prefersReducedMotion()).toBe(false);
  });

  it("reads the browser reduced-motion preference", () => {
    vi.stubGlobal("window", { matchMedia: vi.fn(() => ({ matches: true })) });
    expect(prefersReducedMotion()).toBe(true);
  });
});

describe("Task 17 procedural ambient room tone", () => {
  afterEach(() => {
    contexts.length = 0;
    vi.unstubAllGlobals();
  });

  it("stays silent and creates no AudioContext until SFX is enabled", () => {
    installAudioContext();
    const audio = createStageAudio();

    audio.setAmbientTheme("maritime_noir");

    expect(contexts).toHaveLength(0);
    audio.dispose();
  });

  it("starts a looping ambient bed on enable and rebuilds it for a new theme", () => {
    installAudioContext();
    const audio = createStageAudio();
    audio.setAmbientTheme("maritime_noir");

    audio.setEnabled(true);

    expect(contexts).toHaveLength(1);
    expect(contexts[0].createBufferSource).toHaveBeenCalledTimes(1);
    expect(contexts[0].sources[0].loop).toBe(true);
    expect(contexts[0].sources[0].start).toHaveBeenCalledTimes(1);

    audio.setAmbientTheme("train_noir");

    expect(contexts[0].sources[0].stop).toHaveBeenCalledTimes(1);
    expect(contexts[0].createBufferSource).toHaveBeenCalledTimes(2);
    expect(contexts[0].sources[1].start).toHaveBeenCalledTimes(1);
    audio.dispose();
  });

  it("tailors the ambient filter and hum to all four noir themes", () => {
    installAudioContext();
    const themes: CaseBlueprint["theme"][] = [
      "maritime_noir",
      "gallery_noir",
      "train_noir",
      "custom_noir",
    ];
    const signatures = themes.map((theme) => {
      const audio = createStageAudio();
      audio.setAmbientTheme(theme);
      audio.setEnabled(true);
      const context = contexts.at(-1);
      const signature = `${context?.filters[0]?.frequency.value}:${context?.oscillators[0]?.frequency.value}`;
      audio.dispose();
      return signature;
    });

    expect(new Set(signatures).size).toBe(themes.length);
  });

  it("tears down ambient nodes on mute and closes the context on dispose", () => {
    installAudioContext();
    const muted = createStageAudio();
    muted.setAmbientTheme("gallery_noir");
    muted.setEnabled(true);
    const mutedSource = contexts[0].sources[0];

    muted.setEnabled(false);

    expect(mutedSource.stop).toHaveBeenCalledTimes(1);
    expect(mutedSource.disconnect).toHaveBeenCalled();
    expect(contexts[0].suspend).toHaveBeenCalledTimes(1);
    muted.dispose();

    const disposed = createStageAudio();
    disposed.setAmbientTheme("custom_noir");
    disposed.setEnabled(true);
    const disposedSource = contexts[1].sources[0];

    disposed.dispose();

    expect(disposedSource.stop).toHaveBeenCalledTimes(1);
    expect(disposedSource.disconnect).toHaveBeenCalled();
    expect(contexts[1].close).toHaveBeenCalledTimes(1);
  });

  it("does not start ambient audio when reduced motion is requested", () => {
    installAudioContext(true);
    const audio = createStageAudio();

    audio.setAmbientTheme("maritime_noir");
    audio.setEnabled(true);

    expect(contexts).toHaveLength(0);
    audio.dispose();
  });
});
