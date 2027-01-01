import type { CaseTheme, Mood } from "../lib/schema";

interface StageBackdropProps {
  theme: CaseTheme;
  mood: Mood;
}

const MOOD_LIGHT: Record<Mood, { color: string; opacity: number }> = {
  storm: { color: "var(--muted-chalk)", opacity: 0.08 },
  velvet: { color: "var(--crimson-seal)", opacity: 0.12 },
  tension: { color: "var(--amber-spot)", opacity: 0.07 },
  revelation: { color: "var(--amber-spot)", opacity: 0.16 },
  verdict: { color: "var(--stage-chalk)", opacity: 0.1 },
};

const STAGE_MOTIFS: Record<CaseTheme, string> = {
  maritime_noir: "maritime-radar",
  gallery_noir: "gallery-frames",
  train_noir: "train-carriage",
  custom_noir: "dossier-desk",
};

function MaritimeMotif() {
  return (
    <g data-stage-detail="maritime">
      <path d="M0 382H900M0 430H900M70 382V470M250 382V470M650 382V470M830 382V470" stroke="var(--muted-chalk)" strokeOpacity=".14" strokeWidth="3" />
      <circle cx="132" cy="188" r="54" fill="var(--stage-ink)" fillOpacity=".42" stroke="var(--muted-chalk)" strokeOpacity=".22" strokeWidth="5" />
      <circle cx="132" cy="188" r="40" fill="none" stroke="var(--muted-chalk)" strokeOpacity=".12" strokeWidth="2" />
      <g className="stage-radar-sweep">
        <circle cx="710" cy="146" r="72" fill="none" stroke="var(--amber-spot)" strokeOpacity=".18" strokeWidth="2" />
        <circle cx="710" cy="146" r="46" fill="none" stroke="var(--amber-spot)" strokeOpacity=".12" strokeWidth="2" />
        <path d="M710 146L778 104" stroke="var(--amber-spot)" strokeOpacity=".42" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx="710" cy="146" r="5" fill="var(--amber-spot)" fillOpacity=".55" />
      <g className="stage-rain-drift" stroke="var(--muted-chalk)" strokeOpacity=".13" strokeWidth="2">
        {Array.from({ length: 16 }, (_, index) => (
          <path key={index} d={`M${index * 61 - 30} 0l-24 96`} />
        ))}
      </g>
    </g>
  );
}

function GalleryMotif() {
  return (
    <g data-stage-detail="gallery">
      <g fill="none" stroke="var(--amber-spot)" strokeOpacity=".2" strokeWidth="4">
        <rect x="74" y="72" width="190" height="238" />
        <rect x="88" y="86" width="162" height="210" strokeOpacity=".1" strokeWidth="2" />
        <rect x="636" y="92" width="176" height="218" />
        <rect x="650" y="106" width="148" height="190" strokeOpacity=".1" strokeWidth="2" />
      </g>
      <path className="stage-sweep" d="M430 34L250 430H610Z" fill="var(--amber-spot)" fillOpacity=".07" />
      <path d="M0 348Q220 316 450 350T900 342" fill="none" stroke="var(--crimson-seal)" strokeOpacity=".28" strokeWidth="7" />
      <path d="M0 364Q220 332 450 366T900 358" fill="none" stroke="var(--crimson-seal)" strokeOpacity=".12" strokeWidth="3" />
      <g fill="var(--dossier-paper)" fillOpacity=".1">
        <rect x="318" y="132" width="104" height="136" transform="rotate(-4 370 200)" />
        <rect x="486" y="150" width="92" height="118" transform="rotate(5 532 209)" />
      </g>
    </g>
  );
}

function TrainMotif() {
  return (
    <g data-train-window="true" data-stage-detail="train">
      <rect x="54" y="42" width="792" height="430" rx="34" fill="var(--stage-ink)" fillOpacity=".24" stroke="var(--muted-chalk)" strokeOpacity=".2" strokeWidth="4" />
      <path d="M450 42V472M54 258H846" stroke="var(--muted-chalk)" strokeOpacity=".14" strokeWidth="4" />
      <path d="M84 84Q254 60 424 82M492 414Q684 388 820 416" fill="none" stroke="var(--stage-chalk)" strokeOpacity=".07" strokeWidth="9" strokeLinecap="round" />
      <g className="stage-snow-drift train-snow-drift" fill="var(--stage-chalk)">
        {[
          [126, 92, 2.4], [208, 156, 1.6], [318, 104, 2], [536, 138, 2.2],
          [642, 82, 1.5], [752, 172, 2.5], [166, 342, 1.8], [286, 398, 2.3],
          [574, 356, 1.7], [704, 306, 2.1],
        ].map(([cx, cy, r], index) => (
          <circle key={index} cx={cx} cy={cy} r={r} opacity=".42" />
        ))}
      </g>
    </g>
  );
}

function CustomMotif() {
  return (
    <g data-stage-detail="custom">
      <path d="M0 392L900 354V520H0Z" fill="var(--stage-ink)" fillOpacity=".38" />
      <path className="stage-sweep" d="M704 58L512 394H832Z" fill="var(--amber-spot)" fillOpacity=".08" />
      <g fill="var(--dossier-paper)" fillOpacity=".1" stroke="var(--dossier-paper)" strokeOpacity=".12">
        <rect x="126" y="286" width="196" height="128" transform="rotate(-5 224 350)" />
        <rect x="330" y="308" width="172" height="104" transform="rotate(4 416 360)" />
        <rect x="548" y="274" width="214" height="142" transform="rotate(-2 655 345)" />
      </g>
      <path d="M166 326L398 348L650 318M224 390L416 360L548 330" fill="none" stroke="var(--crimson-seal)" strokeOpacity=".32" strokeWidth="2.5" />
      <g fill="var(--amber-spot)" fillOpacity=".55">
        <circle cx="166" cy="326" r="4" />
        <circle cx="398" cy="348" r="4" />
        <circle cx="650" cy="318" r="4" />
      </g>
    </g>
  );
}

export function StageBackdrop({ theme, mood }: StageBackdropProps) {
  const light = MOOD_LIGHT[mood];
  return (
    <svg
      data-backdrop-theme={theme}
      data-backdrop-mood={mood}
      data-stage-motif={STAGE_MOTIFS[theme]}
      viewBox="0 0 900 520"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="stage-backdrop-glow" cx="72%" cy="18%" r="72%">
          <stop offset="0%" stopColor={light.color} stopOpacity={light.opacity} />
          <stop offset="58%" stopColor={light.color} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="900" height="520" fill="url(#stage-backdrop-glow)" />
      {theme === "maritime_noir" && <MaritimeMotif />}
      {theme === "gallery_noir" && <GalleryMotif />}
      {theme === "train_noir" && <TrainMotif />}
      {theme === "custom_noir" && <CustomMotif />}
    </svg>
  );
}
