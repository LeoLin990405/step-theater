"use client";

import { useId } from "react";

interface SuspectPortraitProps {
  seed: string;
  name: string;
  composure: number;
  active?: boolean;
  size?: "sm" | "md";
}

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const FACE_PATHS = [
  "M78 112C78 78 94 54 120 54C146 54 162 78 162 112V158C162 194 144 220 120 220C96 220 78 194 78 158Z",
  "M82 108C82 76 98 52 120 52C142 52 158 76 158 108V160C158 190 142 218 120 218C98 218 82 190 82 160Z",
  "M76 116C76 82 94 58 120 58C146 58 164 82 164 116V154C164 192 144 222 120 222C96 222 76 192 76 154Z",
];

const HAIR_PATHS = [
  "M74 116C66 72 88 38 120 38C152 38 174 72 166 116L150 88C132 96 108 96 90 88Z",
  "M72 122C64 82 82 42 120 42C158 42 176 82 168 122L154 92C140 104 124 108 108 102L90 92Z",
  "M78 110C70 70 92 44 120 44C148 44 170 70 162 110L148 82L132 94L114 82L96 94Z",
];

export function SuspectPortrait({
  seed,
  name,
  composure,
  active = false,
  size = "md",
}: SuspectPortraitProps) {
  const rawId = useId();
  const id = rawId.replace(/:/g, "");
  const hash = hashSeed(seed);
  const variant = hash % FACE_PATHS.length;
  const value = Math.max(0, Math.min(100, Math.round(composure)));
  const tier = value >= 60 ? "steady" : value >= 30 ? "strained" : "cornered";
  const shadowOpacity = tier === "steady" ? 0.16 : tier === "strained" ? 0.34 : 0.52;
  const accent = tier === "cornered" ? "var(--crimson-seal)" : "var(--amber-spot)";
  const browTilt = tier === "steady" ? 0 : tier === "strained" ? 5 : 9;
  const mouthPath =
    tier === "steady"
      ? "M106 178Q120 184 134 178"
      : tier === "strained"
        ? "M107 180Q120 176 133 180"
        : "M108 177Q120 170 132 177Q120 194 108 177Z";

  return (
    <div
      className={`relative overflow-hidden border bg-stage-ink ${
        size === "sm" ? "h-24" : "h-64"
      } ${active ? "border-amber-spot shadow-[0_0_0_1px_var(--amber-spot)]" : "border-stage-line"}`}
      data-portrait-seed={seed}
      data-portrait-variant={variant}
      data-composure-tier={tier}
      data-active={active}
    >
      <svg
        viewBox="0 0 240 300"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={`${name}, composure ${value}%`}
        className="h-full w-full"
      >
        <title>{name}</title>
        <defs>
          <linearGradient id={`${id}-backdrop`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#1A1F29" />
            <stop offset="1" stopColor="#12151C" />
          </linearGradient>
          <radialGradient id={`${id}-light`} cx="28%" cy="24%" r="78%">
            <stop offset="0" stopColor={accent} stopOpacity=".42" />
            <stop offset="1" stopColor={accent} stopOpacity="0" />
          </radialGradient>
          <pattern id={`${id}-hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
            <path d="M0 0V7" stroke="#12151C" strokeOpacity=".24" strokeWidth="1" />
          </pattern>
          <pattern id={`${id}-grain`} width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="3" r=".55" fill="#EAE4D7" fillOpacity=".12" />
            <circle cx="7" cy="7" r=".4" fill="#EAE4D7" fillOpacity=".08" />
          </pattern>
          <clipPath id={`${id}-face`}>
            <path d={FACE_PATHS[variant]} />
          </clipPath>
        </defs>

        <rect width="240" height="300" fill={`url(#${id}-backdrop)`} />
        <rect width="240" height="300" fill={`url(#${id}-light)`} />
        <path d="M0 246L240 190V300H0Z" fill="#12151C" opacity=".72" />
        <path d="M18 0V300M222 0V300" stroke="#EAE4D7" strokeOpacity=".08" />

        <path d="M28 300C34 246 64 220 92 210H148C176 220 206 246 212 300Z" fill="#1A1F29" stroke="#12151C" strokeWidth="5" />
        <path d="M92 210L120 252L148 210L134 198H106Z" fill="#EAE4D7" stroke="#12151C" strokeWidth="4" />
        <path d={variant === 1 ? "M100 204L120 234L140 204" : "M94 208L120 246L146 208"} fill="none" stroke="#12151C" strokeWidth="5" />
        {variant === 2 && <path d="M104 214L120 228L136 214L146 208L132 238H108L94 208Z" fill="var(--crimson-seal)" opacity=".72" />}

        <path d={FACE_PATHS[variant]} fill="#EAE4D7" stroke="#12151C" strokeWidth="5" />
        <g clipPath={`url(#${id}-face)`}>
          <path d="M120 58H178V222H120Z" fill="var(--crimson-seal)" opacity={shadowOpacity} />
          <path d="M78 150L160 112V222H78Z" fill={`url(#${id}-hatch)`} opacity=".7" />
          <path d="M92 132L108 126M88 146L106 140M86 160L104 154" stroke="#12151C" strokeOpacity=".28" strokeWidth="2" />
        </g>
        <path d={HAIR_PATHS[variant]} fill="#12151C" stroke="#12151C" strokeWidth="4" />
        <path d="M88 92Q104 70 126 74M116 64Q136 66 150 84" fill="none" stroke="#EAE4D7" strokeOpacity=".16" strokeWidth="3" />

        <path d={`M92 ${132 - browTilt}L108 ${132 + browTilt}`} stroke="#12151C" strokeWidth="5" strokeLinecap="round" />
        <path d={`M132 ${132 + browTilt}L148 ${132 - browTilt}`} stroke="#12151C" strokeWidth="5" strokeLinecap="round" />
        <path d="M98 142H108M132 142H142" stroke="#12151C" strokeWidth="4" strokeLinecap="round" />
        <path d="M120 140L114 160L124 162" fill="none" stroke="#12151C" strokeWidth="3" strokeLinejoin="round" />
        <path d={mouthPath} fill={tier === "cornered" ? "#12151C" : "none"} stroke="#12151C" strokeWidth="3" strokeLinecap="round" />
        {tier !== "steady" && <path d="M158 126C168 138 166 150 158 154C150 150 148 138 158 126Z" fill="#9BA3B0" stroke="#12151C" strokeWidth="2" />}
        {tier === "cornered" && (
          <g stroke="#EAE4D7" strokeOpacity=".5" strokeWidth="2">
            <path d="M66 120L58 112M64 136H54M174 120L182 112M176 136H186" />
          </g>
        )}

        <rect width="240" height="300" fill={`url(#${id}-grain)`} pointerEvents="none" />
        <path d="M12 12H228V288H12Z" fill="none" stroke="#EAE4D7" strokeOpacity=".12" />
      </svg>
    </div>
  );
}
