"use client";

import { useEffect, useState } from "react";

type HealthResponse = {
  ok: boolean;
  mode: "live" | "mock";
  configured: boolean;
};

export function EngineBadge() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("health"))))
      .then((data: HealthResponse) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const offline = !health || failed || health.mode === "mock" || !health.configured;
  const label = failed
    ? "Engine unavailable"
    : !health
      ? "Checking engine"
      : offline
        ? "Offline Demo"
        : "Live · Step 5";

  return (
    <span
      className="inline-flex items-center gap-2 border border-stage-line bg-stage-surface px-3 py-1.5 text-sm text-stage-chalk"
      role="status"
      aria-live="polite"
    >
      <span
        className={`h-2 w-2 rounded-full ${offline ? "bg-muted-chalk" : "bg-amber-spot"}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
