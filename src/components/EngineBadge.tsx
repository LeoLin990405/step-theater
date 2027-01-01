"use client";

import { useEffect, useState } from "react";

export type HealthResponse = {
  ok: boolean;
  mode: "live" | "mock";
  configured: boolean;
  model?: string;
};

export type EngineAvailability = "checking" | "mock" | "live-ready" | "unavailable";

export function deriveEngineAvailability(
  health: HealthResponse | null,
  failed: boolean,
): EngineAvailability {
  if (failed) return "unavailable";
  if (!health) return "checking";
  if (health.mode === "mock") return "mock";
  return health.configured ? "live-ready" : "unavailable";
}

export function EngineBadge({
  onAvailabilityChange,
}: {
  onAvailabilityChange?: (availability: EngineAvailability) => void;
} = {}) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("health"))))
      .then((data: HealthResponse) => {
        if (!active) return;
        setHealth(data);
        onAvailabilityChange?.(deriveEngineAvailability(data, false));
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        onAvailabilityChange?.("unavailable");
      });
    return () => {
      active = false;
    };
  }, [onAvailabilityChange]);

  const availability = deriveEngineAvailability(health, failed);
  const label =
    availability === "checking"
      ? "Checking engine"
      : availability === "mock"
        ? "Offline Demo"
        : availability === "live-ready"
          ? "Live · Step 5"
          : "Live · Unconfigured";
  const dotClass =
    availability === "live-ready"
      ? "bg-amber-spot"
      : availability === "unavailable"
        ? "bg-crimson-seal"
        : "bg-muted-chalk";

  return (
    <span
      data-engine-availability={availability}
      className="inline-flex items-center gap-2 border border-stage-line bg-stage-surface px-3 py-1.5 text-sm text-stage-chalk"
      role="status"
      aria-live="polite"
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
      {label}
    </span>
  );
}
