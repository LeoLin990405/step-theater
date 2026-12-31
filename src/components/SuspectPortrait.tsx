"use client";

import { useId } from "react";

interface SuspectPortraitProps {
  seed: string;
  name: string;
  composure: number;
  active?: boolean;
  size?: "sm" | "md";
}

const PORTRAITS = [
  {
    accessory: "peacoat-cap",
    head: "M82 116C82 84 96 62 120 62C144 62 158 84 158 116V154C158 188 142 214 120 214C98 214 82 188 82 154Z",
    body: "M12 300C20 252 54 224 92 212H148C186 224 220 252 228 300Z",
  },
  {
    accessory: "spectacles-high-collar",
    head: "M88 110C88 80 101 58 120 58C139 58 152 80 152 110V156C152 188 139 216 120 216C101 216 88 188 88 156Z",
    body: "M30 300C38 254 70 228 98 216H142C170 228 202 254 210 300Z",
  },
  {
    accessory: "trench-fedora",
    head: "M80 118C80 86 96 64 120 64C144 64 160 86 160 118V152C160 186 144 212 120 212C96 212 80 186 80 152Z",
    body: "M8 300C18 248 52 222 90 210H150C188 222 222 248 232 300Z",
  },
  {
    accessory: "silk-scarf-brooch",
    head: "M86 112C86 80 100 60 120 60C140 60 154 80 154 112V156C154 190 140 218 120 218C100 218 86 190 86 156Z",
    body: "M20 300C28 252 62 226 96 214H144C178 226 212 252 220 300Z",
  },
  {
    accessory: "overcoat-pocket-square",
    head: "M84 114C84 82 98 58 120 58C142 58 156 82 156 114V154C156 190 142 216 120 216C98 216 84 190 84 154Z",
    body: "M10 300C20 246 56 220 94 208H146C184 220 220 246 230 300Z",
  },
] as const;

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash ^ (hash >>> 13)) >>> 0;
}

function Accessory({ variant, accent }: { variant: number; accent: string }) {
  if (variant === 0) {
    return (
      <g>
        <path d="M78 88L86 58Q120 42 154 58L162 88Z" fill="#11151D" stroke={accent} strokeOpacity=".42" strokeWidth="2" />
        <path d="M68 88Q120 78 172 88L166 98H74Z" fill="#090C12" stroke={accent} strokeOpacity=".55" strokeWidth="2" />
        <path d="M92 212L120 244L148 212L136 204H104Z" fill="#171C26" stroke={accent} strokeOpacity=".32" strokeWidth="2" />
        <path d="M120 244V300" stroke="#EAE4D7" strokeOpacity=".12" strokeWidth="2" />
        <circle cx="132" cy="252" r="3" fill={accent} fillOpacity=".72" />
        <circle cx="132" cy="272" r="3" fill={accent} fillOpacity=".72" />
      </g>
    );
  }

  if (variant === 1) {
    return (
      <g>
        <path d="M94 202L104 232H136L146 202L134 194H106Z" fill="#171C26" stroke={accent} strokeOpacity=".38" strokeWidth="2" />
        <path d="M98 232L120 254L142 232" fill="none" stroke="#EAE4D7" strokeOpacity=".16" strokeWidth="2" />
        <g fill="none" stroke={accent} strokeOpacity=".76" strokeWidth="2.4">
          <rect x="91" y="120" width="24" height="18" rx="7" />
          <rect x="125" y="120" width="24" height="18" rx="7" />
          <path d="M115 127Q120 123 125 127M91 124L82 120M149 124L158 120" />
        </g>
      </g>
    );
  }

  if (variant === 2) {
    return (
      <g>
        <path d="M80 86L90 54Q120 42 150 54L160 86Z" fill="#11151D" stroke={accent} strokeOpacity=".42" strokeWidth="2" />
        <path d="M62 88Q120 76 178 88L170 98H70Z" fill="#090C12" stroke={accent} strokeOpacity=".56" strokeWidth="2" />
        <path d="M92 210L120 238L148 210L160 300H80Z" fill="#151A23" stroke={accent} strokeOpacity=".28" strokeWidth="2" />
        <path d="M92 210L74 252L104 244L120 238L136 244L166 252L148 210" fill="#1D232E" stroke="#EAE4D7" strokeOpacity=".12" strokeWidth="2" />
        <path d="M78 268H162" stroke={accent} strokeOpacity=".45" strokeWidth="3" />
        <rect x="112" y="262" width="16" height="12" fill="#090C12" stroke={accent} strokeOpacity=".55" strokeWidth="2" />
      </g>
    );
  }

  if (variant === 3) {
    return (
      <g>
        <path d="M94 204Q120 222 146 204L156 224Q120 250 84 224Z" fill="#5A2528" stroke={accent} strokeOpacity=".52" strokeWidth="2" />
        <path d="M128 232L150 280L134 274L120 300L112 238Z" fill="#6E2C2E" stroke={accent} strokeOpacity=".38" strokeWidth="2" />
        <circle cx="120" cy="220" r="10" fill={accent} fillOpacity=".82" />
        <circle cx="120" cy="220" r="4" fill="#12151C" />
        <path d="M113 220H127M120 213V227" stroke="#12151C" strokeWidth="1.5" />
      </g>
    );
  }

  return (
    <g>
      <path d="M92 208L120 238L148 208L162 300H78Z" fill="#151A23" stroke={accent} strokeOpacity=".3" strokeWidth="2" />
      <path d="M92 208L70 250L104 242L120 238L136 242L170 250L148 208" fill="#1D232E" stroke="#EAE4D7" strokeOpacity=".13" strokeWidth="2" />
      <path d="M142 258H174V274H142Z" fill="#0C0F15" stroke={accent} strokeOpacity=".4" strokeWidth="2" />
      <path d="M146 258L151 246L158 258L165 244L170 258Z" fill="#EAE4D7" fillOpacity=".78" />
      <path d="M120 238V300" stroke="#EAE4D7" strokeOpacity=".1" strokeWidth="2" />
    </g>
  );
}

export function SuspectPortrait({
  seed,
  name,
  composure,
  active = false,
  size = "md",
}: SuspectPortraitProps) {
  const rawId = useId();
  const id = rawId.replace(/:/g, "");
  const variant = hashSeed(seed) % PORTRAITS.length;
  const portrait = PORTRAITS[variant]!;
  const value = Math.max(0, Math.min(100, Math.round(composure)));
  const tier = value >= 60 ? "steady" : value >= 30 ? "strained" : "cornered";
  const accent = tier === "cornered" ? "var(--crimson-seal)" : "var(--amber-spot)";
  const lightX = tier === "steady" ? 24 : tier === "strained" ? 12 : 78;
  const slatCount = tier === "steady" ? 5 : tier === "strained" ? 8 : 11;
  const slatWidth = tier === "steady" ? 7 : tier === "strained" ? 11 : 15;
  const subjectTransform =
    tier === "steady"
      ? "translate(0 0)"
      : tier === "strained"
        ? "translate(15 3) rotate(2 120 180)"
        : "translate(-13 8) rotate(-4 120 180)";

  return (
    <div
      className={`relative overflow-hidden border bg-stage-ink ${
        size === "sm" ? "h-24" : "h-64"
      } ${active ? "border-amber-spot shadow-[0_0_0_1px_var(--amber-spot)]" : "border-stage-line"}`}
      data-portrait-seed={seed}
      data-portrait-variant={variant}
      data-portrait-accessory={portrait.accessory}
      data-render-style="editorial-silhouette"
      data-composure-tier={tier}
      data-active={active}
    >
      <svg
        viewBox="0 0 240 300"
        preserveAspectRatio={size === "sm" ? "xMidYMin meet" : "xMidYMid slice"}
        role="img"
        aria-label={`${name}, composure ${value}%`}
        className="h-full w-full"
      >
        <title>{name}</title>
        <defs>
          <linearGradient id={`${id}-backdrop`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#27303E" />
            <stop offset=".52" stopColor="#171C26" />
            <stop offset="1" stopColor="#0B0E14" />
          </linearGradient>
          <radialGradient id={`${id}-light`} cx={`${lightX}%`} cy="28%" r="72%">
            <stop offset="0" stopColor={accent} stopOpacity={tier === "cornered" ? ".48" : ".4"} />
            <stop offset=".48" stopColor={accent} stopOpacity=".12" />
            <stop offset="1" stopColor={accent} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={accent} stopOpacity=".2" />
            <stop offset="1" stopColor={accent} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-silhouette`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#11151D" />
            <stop offset=".58" stopColor="#090C12" />
            <stop offset="1" stopColor="#05070B" />
          </linearGradient>
          <pattern id={`${id}-grain`} width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="3" r=".55" fill="#EAE4D7" fillOpacity=".12" />
            <circle cx="7" cy="7" r=".4" fill="#EAE4D7" fillOpacity=".08" />
          </pattern>
          <clipPath id={`${id}-rim`}>
            <rect x={tier === "cornered" ? 146 : 0} y="0" width="94" height="300" />
          </clipPath>
        </defs>

        <rect width="240" height="300" fill={`url(#${id}-backdrop)`} />
        <rect width="240" height="300" fill={`url(#${id}-light)`} />
        <path d="M-40 0H118L226 300H18Z" fill={`url(#${id}-beam)`} />

        {tier === "cornered" ? (
          <g fill="none" stroke={accent} strokeWidth="2" strokeOpacity=".5">
            <path d="M54 86A74 74 0 0 1 150 58" />
            <path d="M171 105A74 74 0 0 1 187 172" />
            <path d="M157 215A74 74 0 0 1 76 228" />
            <path d="M42 194A74 74 0 0 1 31 126" />
          </g>
        ) : (
          <circle
            cx={tier === "steady" ? 120 : 98}
            cy="132"
            r={tier === "steady" ? 82 : 70}
            fill="none"
            stroke={accent}
            strokeOpacity={tier === "steady" ? ".18" : ".26"}
            strokeWidth="2"
          />
        )}

        <g transform={`rotate(${tier === "strained" ? -31 : -24} 120 150)`} stroke="#05070B" strokeOpacity={tier === "steady" ? ".34" : ".58"}>
          {Array.from({ length: slatCount }, (_, index) => (
            <path
              key={index}
              d={`M-120 ${18 + index * 34}H360`}
              strokeWidth={slatWidth}
            />
          ))}
        </g>

        <g transform={subjectTransform}>
          <g fill="none" stroke={accent} strokeWidth="5" strokeOpacity=".72" transform="translate(4 -2)">
            <path d={portrait.body} />
            <path d={portrait.head} />
          </g>
          <path d={portrait.body} fill={`url(#${id}-silhouette)`} stroke="#05070B" strokeWidth="2" />
          <path d={portrait.head} fill={`url(#${id}-silhouette)`} stroke="#05070B" strokeWidth="2" />
          <g clipPath={`url(#${id}-rim)`} fill="none" stroke={accent} strokeWidth="2.4" strokeOpacity=".86">
            <path d={portrait.body} />
            <path d={portrait.head} />
          </g>
          <Accessory variant={variant} accent={accent} />
        </g>

        <path d="M0 274L240 244V300H0Z" fill="#05070B" opacity=".56" />
        <rect width="240" height="300" fill={`url(#${id}-grain)`} pointerEvents="none" />
        <path d="M12 12H228V288H12Z" fill="none" stroke="#EAE4D7" strokeOpacity=".12" />
      </svg>
    </div>
  );
}
