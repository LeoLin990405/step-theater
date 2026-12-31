"use client";

import { useId } from "react";
import type { CaseTheme } from "../lib/schema";

interface PlaybillPosterProps {
  theme: CaseTheme;
  title: string;
  subtitle?: string;
  className?: string;
}

export function PlaybillPoster({ theme, title, subtitle, className = "" }: PlaybillPosterProps) {
  const rawId = useId();
  const id = rawId.replace(/:/g, "");
  const common = {
    fill: "none",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <div
      className={`relative isolate aspect-[16/10] max-h-[220px] w-full overflow-hidden border border-stage-line bg-stage-surface ${className}`}
      data-poster-theme={theme}
    >
      <svg
        viewBox="0 0 600 720"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={`${title} playbill artwork`}
        className="h-full w-full"
      >
        <title>{title}</title>
        <defs>
          <linearGradient id={`${id}-sea`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1A1F29" />
            <stop offset="1" stopColor="#12151C" />
          </linearGradient>
          <linearGradient id={`${id}-velvet`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#C94038" stopOpacity=".42" />
            <stop offset=".55" stopColor="#1A1F29" />
            <stop offset="1" stopColor="#12151C" />
          </linearGradient>
          <radialGradient id={`${id}-spot`} cx="50%" cy="0%" r="80%">
            <stop offset="0" stopColor="#E5A93B" stopOpacity=".34" />
            <stop offset="1" stopColor="#E5A93B" stopOpacity="0" />
          </radialGradient>
          <pattern id={`${id}-rain`} width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
            <path d="M4 0V18" stroke="#9BA3B0" strokeOpacity=".22" strokeWidth="1" />
          </pattern>
          <pattern id={`${id}-grain`} width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r=".6" fill="#EAE4D7" fillOpacity=".08" />
            <circle cx="6" cy="5" r=".45" fill="#EAE4D7" fillOpacity=".06" />
          </pattern>
        </defs>

        {theme === "maritime_noir" && (
          <g data-motif="radar">
            <rect width="600" height="720" fill={`url(#${id}-sea)`} />
            <rect width="600" height="720" fill={`url(#${id}-spot)`} />
            <rect width="600" height="720" fill={`url(#${id}-rain)`} />
            <circle cx="438" cy="168" r="92" stroke="#9BA3B0" strokeOpacity=".28" />
            <circle cx="438" cy="168" r="58" stroke="#9BA3B0" strokeOpacity=".2" />
            <circle cx="438" cy="168" r="24" stroke="#E5A93B" strokeOpacity=".7" />
            <path d="M438 76V260M346 168H530" stroke="#9BA3B0" strokeOpacity=".16" />
            <path d="M438 168L501 111" stroke="#E5A93B" strokeWidth="2" strokeOpacity=".8" />
            <circle cx="392" cy="214" r="4" fill="#C94038" />
            <path d="M0 520Q90 492 180 520T360 520T600 512V720H0Z" fill="#12151C" />
            <path d="M0 548Q100 522 200 548T400 548T600 540" stroke="#2B3242" strokeWidth="2" />
            <path d="M92 508H360L332 548H128Z" fill="#1A1F29" stroke="#9BA3B0" strokeOpacity=".32" />
            <path d="M190 508V462H268V508M214 462V430H244V462" fill="#12151C" stroke="#9BA3B0" strokeOpacity=".32" />
            <path d="M230 430V396" stroke="#9BA3B0" strokeOpacity=".4" />
            <path d="M230 396L286 414L230 424Z" fill="#C94038" fillOpacity=".72" />
            <path d="M360 548C420 590 470 618 600 628" stroke="#E5A93B" strokeWidth="2" strokeOpacity=".55" />
            <text x="48" y="104" fill="#E6E2D8" fontFamily="var(--font-serif)" fontSize="34">
              North Atlantic
            </text>
            <text x="48" y="136" fill="#9BA3B0" fontFamily="var(--font-mono)" fontSize="15">
              02:14 GMT · storm warning
            </text>
          </g>
        )}

        {theme === "gallery_noir" && (
          <g data-motif="frame">
            <rect width="600" height="720" fill={`url(#${id}-velvet)`} />
            <rect width="600" height="720" fill={`url(#${id}-spot)`} />
            <path d="M0 0H150C120 120 138 258 92 386C58 474 70 594 0 720Z" fill="#12151C" fillOpacity=".82" />
            <path d="M600 0H450C480 120 462 258 508 386C542 474 530 594 600 720Z" fill="#12151C" fillOpacity=".82" />
            <path d="M54 0C88 180 58 430 30 720M546 0C512 180 542 430 570 720" stroke="#C94038" strokeOpacity=".28" strokeWidth="3" />
            <rect x="176" y="150" width="248" height="336" fill="#12151C" stroke="#E5A93B" strokeWidth="10" />
            <rect x="194" y="168" width="212" height="300" fill="#1A1F29" stroke="#E5A93B" strokeOpacity=".42" strokeWidth="2" />
            <circle cx="300" cy="282" r="62" fill="#EAE4D7" fillOpacity=".1" />
            <path d="M244 390C270 342 292 326 300 326C308 326 330 342 356 390" fill="#12151C" stroke="#9BA3B0" strokeOpacity=".28" />
            <path d="M300 94V150" stroke="#E5A93B" strokeOpacity=".7" />
            <path d="M278 150H322L334 178H266Z" fill="#E5A93B" fillOpacity=".76" />
            <ellipse cx="300" cy="520" rx="122" ry="20" fill="#12151C" fillOpacity=".72" />
            <path d="M206 508H394L374 548H226Z" fill="#1A1F29" stroke="#E5A93B" strokeOpacity=".36" />
            <text x="214" y="598" fill="#E6E2D8" fontFamily="var(--font-serif)" fontSize="30">
              Four minutes of darkness
            </text>
            <text x="214" y="630" fill="#9BA3B0" fontFamily="var(--font-mono)" fontSize="15">
              Vienna · 21:08–21:12
            </text>
          </g>
        )}

        {theme === "custom_noir" && (
          <g data-motif="dossier">
            <rect width="600" height="720" fill="#1A1F29" />
            <rect width="600" height="720" fill={`url(#${id}-spot)`} />
            <circle cx="448" cy="142" r="74" fill="#EAE4D7" fillOpacity=".1" />
            <circle cx="448" cy="142" r="74" stroke="#E5A93B" strokeOpacity=".36" />
            <g transform="rotate(-7 300 380)">
              <rect x="126" y="188" width="330" height="410" fill="#EAE4D7" />
              <rect x="150" y="214" width="282" height="2" fill="#1B1E24" fillOpacity=".32" />
              <rect x="150" y="250" width="210" height="8" fill="#1B1E24" fillOpacity=".72" />
              <rect x="150" y="274" width="264" height="3" fill="#1B1E24" fillOpacity=".28" />
              <rect x="150" y="292" width="238" height="3" fill="#1B1E24" fillOpacity=".28" />
              <rect x="150" y="310" width="256" height="3" fill="#1B1E24" fillOpacity=".28" />
              <circle cx="220" cy="396" r="38" stroke="#C94038" strokeWidth="5" strokeOpacity=".78" />
              <path d="M247 423L290 466" stroke="#1B1E24" strokeWidth="12" />
              <rect x="150" y="514" width="150" height="3" fill="#1B1E24" fillOpacity=".28" />
              <rect x="150" y="532" width="204" height="3" fill="#1B1E24" fillOpacity=".28" />
            </g>
            <path d="M92 620C150 588 202 640 260 608C318 576 370 640 432 606C486 576 532 604 564 590" stroke="#E5A93B" strokeOpacity=".46" strokeWidth="2" />
            <text x="92" y="102" fill="#E6E2D8" fontFamily="var(--font-serif)" fontSize="32">
              An unwritten case file
            </text>
          </g>
        )}

        <rect width="600" height="720" fill={`url(#${id}-grain)`} pointerEvents="none" />
        <rect x="18" y="18" width="564" height="684" stroke="#EAE4D7" strokeOpacity=".14" fill="none" />
        {subtitle && (
          <text x="300" y="678" textAnchor="middle" fill="#E6E2D8" fontFamily="var(--font-sans)" fontSize="16">
            {subtitle}
          </text>
        )}
        <path d="M44 64H112M488 64H556" stroke="#E5A93B" strokeOpacity=".5" />
      </svg>
    </div>
  );
}
