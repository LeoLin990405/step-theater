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

  return (
    <div
      className={`relative isolate aspect-[16/10] max-h-[220px] w-full overflow-hidden border border-stage-line bg-stage-surface ${className}`}
      data-poster-theme={theme}
    >
      <svg
        viewBox="0 0 600 375"
        preserveAspectRatio="xMidYMid meet"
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
          <linearGradient id={`${id}-snow`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#273446" />
            <stop offset="1" stopColor="#12151C" />
          </linearGradient>
          <radialGradient id={`${id}-spot`} cx="50%" cy="0%" r="80%">
            <stop offset="0" stopColor="#E5A93B" stopOpacity=".34" />
            <stop offset="1" stopColor="#E5A93B" stopOpacity="0" />
          </radialGradient>
          <pattern id={`${id}-rain`} width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
            <path d="M4 0V18" stroke="#9BA3B0" strokeOpacity=".22" />
          </pattern>
          <pattern id={`${id}-snowfall`} width="42" height="42" patternUnits="userSpaceOnUse">
            <circle cx="8" cy="12" r="1.2" fill="#EAE4D7" fillOpacity=".42" />
            <circle cx="29" cy="31" r=".8" fill="#EAE4D7" fillOpacity=".28" />
          </pattern>
          <pattern id={`${id}-grain`} width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r=".6" fill="#EAE4D7" fillOpacity=".08" />
            <circle cx="6" cy="5" r=".45" fill="#EAE4D7" fillOpacity=".06" />
          </pattern>
        </defs>

        {theme === "maritime_noir" && (
          <g data-motif="radar">
            <rect width="600" height="375" fill={`url(#${id}-sea)`} />
            <rect width="600" height="375" fill={`url(#${id}-spot)`} />
            <rect width="600" height="375" fill={`url(#${id}-rain)`} />
            <circle cx="474" cy="105" r="70" stroke="#9BA3B0" strokeOpacity=".28" />
            <circle cx="474" cy="105" r="44" stroke="#9BA3B0" strokeOpacity=".2" />
            <circle cx="474" cy="105" r="18" stroke="#E5A93B" strokeOpacity=".7" />
            <path d="M474 35V175M404 105H544" stroke="#9BA3B0" strokeOpacity=".16" />
            <path d="M474 105L524 58" stroke="#E5A93B" strokeWidth="2" strokeOpacity=".8" />
            <circle cx="440" cy="139" r="4" fill="#C94038" />
            <path d="M0 300Q90 276 180 300T360 300T600 292V375H0Z" fill="#12151C" />
            <path d="M118 292H344L316 326H146Z" fill="#1A1F29" stroke="#9BA3B0" strokeOpacity=".32" />
            <path d="M204 292V254H272V292M226 254V230H250V254" fill="#12151C" stroke="#9BA3B0" strokeOpacity=".32" />
            <path d="M238 230V202" stroke="#9BA3B0" strokeOpacity=".4" />
            <path d="M238 202L284 216L238 224Z" fill="#C94038" fillOpacity=".72" />
            <text x="42" y="72" fill="#E6E2D8" fontFamily="var(--font-serif)" fontSize="30">
              North Atlantic
            </text>
            <text x="42" y="101" fill="#9BA3B0" fontFamily="var(--font-mono)" fontSize="13">
              02:14 GMT · storm warning
            </text>
          </g>
        )}

        {theme === "gallery_noir" && (
          <g data-motif="frame">
            <rect width="600" height="375" fill={`url(#${id}-velvet)`} />
            <rect width="600" height="375" fill={`url(#${id}-spot)`} />
            <path d="M0 0H112C88 90 102 190 70 282C48 340 58 360 0 375Z" fill="#12151C" fillOpacity=".82" />
            <path d="M600 0H488C512 90 498 190 530 282C552 340 542 360 600 375Z" fill="#12151C" fillOpacity=".82" />
            <path d="M42 0C70 120 46 260 24 375M558 0C530 120 554 260 576 375" stroke="#C94038" strokeOpacity=".28" strokeWidth="3" />
            <rect x="211" y="58" width="178" height="238" fill="#12151C" stroke="#E5A93B" strokeWidth="8" />
            <rect x="225" y="72" width="150" height="210" fill="#1A1F29" stroke="#E5A93B" strokeOpacity=".42" strokeWidth="2" />
            <circle cx="300" cy="146" r="42" fill="#EAE4D7" fillOpacity=".1" />
            <path d="M258 232C278 198 294 186 300 186C306 186 322 198 342 232" fill="#12151C" stroke="#9BA3B0" strokeOpacity=".28" />
            <path d="M300 28V58" stroke="#E5A93B" strokeOpacity=".7" />
            <path d="M282 58H318L328 82H272Z" fill="#E5A93B" fillOpacity=".76" />
            <text x="300" y="334" textAnchor="middle" fill="#E6E2D8" fontFamily="var(--font-serif)" fontSize="24">
              Four minutes of darkness
            </text>
            <text x="300" y="357" textAnchor="middle" fill="#9BA3B0" fontFamily="var(--font-mono)" fontSize="12">
              Vienna · 21:08–21:12
            </text>
          </g>
        )}

        {theme === "custom_noir" && (
          <g data-motif="dossier">
            <rect width="600" height="375" fill="#1A1F29" />
            <rect width="600" height="375" fill={`url(#${id}-spot)`} />
            <circle cx="470" cy="92" r="52" fill="#EAE4D7" fillOpacity=".1" />
            <circle cx="470" cy="92" r="52" stroke="#E5A93B" strokeOpacity=".36" />
            <g transform="rotate(-5 300 190)">
              <rect x="188" y="54" width="224" height="268" fill="#EAE4D7" />
              <rect x="208" y="76" width="184" height="2" fill="#1B1E24" fillOpacity=".32" />
              <rect x="208" y="101" width="142" height="7" fill="#1B1E24" fillOpacity=".72" />
              <rect x="208" y="121" width="176" height="3" fill="#1B1E24" fillOpacity=".28" />
              <rect x="208" y="136" width="158" height="3" fill="#1B1E24" fillOpacity=".28" />
              <rect x="208" y="151" width="170" height="3" fill="#1B1E24" fillOpacity=".28" />
              <circle cx="260" cy="216" r="30" stroke="#C94038" strokeWidth="5" strokeOpacity=".78" />
              <path d="M282 238L316 270" stroke="#1B1E24" strokeWidth="10" />
              <rect x="208" y="286" width="104" height="3" fill="#1B1E24" fillOpacity=".28" />
            </g>
            <path d="M74 326C128 298 174 344 226 314C278 284 326 340 382 310C438 280 486 316 540 300" stroke="#E5A93B" strokeOpacity=".46" strokeWidth="2" />
            <text x="42" y="62" fill="#E6E2D8" fontFamily="var(--font-serif)" fontSize="26">
              An unwritten case file
            </text>
          </g>
        )}

        {theme === "train_noir" && (
          <g data-motif="train">
            <rect width="600" height="375" fill={`url(#${id}-snow)`} />
            <rect width="600" height="375" fill={`url(#${id}-snowfall)`} />
            <circle cx="492" cy="70" r="38" fill="#EAE4D7" fillOpacity=".72" />
            <path d="M0 224L92 126L168 206L258 112L372 224L470 154L600 238V375H0Z" fill="#12151C" fillOpacity=".78" />
            <path d="M0 282Q120 252 240 282T480 282T600 276V375H0Z" fill="#EAE4D7" fillOpacity=".12" />
            <path d="M62 206H538V294H62Z" fill="#1A1F29" stroke="#9BA3B0" strokeOpacity=".4" strokeWidth="2" />
            <path d="M62 206L94 176H506L538 206Z" fill="#12151C" stroke="#9BA3B0" strokeOpacity=".32" />
            {[112, 178, 244, 310, 376, 442].map((x) => (
              <rect key={x} x={x} y="220" width="42" height="38" fill="#E5A93B" fillOpacity=".58" />
            ))}
            <path d="M62 294H538" stroke="#C94038" strokeWidth="5" strokeOpacity=".78" />
            {[126, 224, 386, 484].map((x) => (
              <circle key={x} cx={x} cy="302" r="18" fill="#12151C" stroke="#9BA3B0" strokeOpacity=".42" strokeWidth="3" />
            ))}
            <path d="M300 176V142" stroke="#9BA3B0" strokeOpacity=".4" />
            <text x="42" y="66" fill="#E6E2D8" fontFamily="var(--font-serif)" fontSize="28">
              Midnight sleeper
            </text>
            <text x="42" y="94" fill="#9BA3B0" fontFamily="var(--font-mono)" fontSize="13">
              Zurich · one snowbound carriage
            </text>
          </g>
        )}

        <rect width="600" height="375" fill={`url(#${id}-grain)`} pointerEvents="none" />
        <rect x="18" y="18" width="564" height="339" stroke="#EAE4D7" strokeOpacity=".14" fill="none" />
        <path d="M44 38H112M488 38H556" stroke="#E5A93B" strokeOpacity=".5" />
        {subtitle && (
          <text x="300" y="362" textAnchor="middle" fill="#E6E2D8" fontFamily="var(--font-sans)" fontSize="13">
            {subtitle}
          </text>
        )}
      </svg>
    </div>
  );
}
