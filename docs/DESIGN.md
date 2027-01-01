# Step Theater — Visual & Experience Design (`DESIGN.md`)

## 1. Creative Direction: Mid-Century Cinema Dossier & Noir Stagecraft

Step Theater is an **interactive mystery stage**, not a chatbot. Every screen should feel like stepping into a dimly lit repertory theater holding an archival case dossier—tactile ivory evidence slips laid against deep midnight-navy velvet, lit by a single warm tungsten spotlight.

### Anti-Patterns Strictly Forbidden
- No generic `#0B0B0B` pure-black backgrounds with neon green/purple gradients.
- No identical SaaS card grids with uniform shadows and pill badges.
- No tracked-out ALL-CAPS eyebrows (`CASE 01 · INTERACTIVE`) above every heading.
- No chat-bubble message stream (`user` right / `assistant` left). Dialogue is formatted like a **printed stage playscript** with speaker cues and stage directions.
- No unprompted scroll/hover animations on every card. Spend visual boldness in **one signature moment**: the **Contradiction Flash**.

---

## 2. Design Tokens

### Color Palette (6 Named Values)

| Token | Hex | Role |
|---|---|---|
| `--stage-ink` | `#12151C` | Auditorium canvas, primary viewport background |
| `--stage-surface` | `#1A1F29` | Proscenium header bar, control dock, quiet framing |
| `--stage-line` | `#2B3242` | Hairline structural dividers (1px solid) |
| `--dossier-paper` | `#EAE4D7` | Physical clue cards, printed evidence transcripts, archival ink surface |
| `--dossier-ink` | `#1B1E24` | High-contrast body text printed on `--dossier-paper` |
| `--amber-spot` | `#E5A93B` | Warm tungsten stage spotlight, active selection, primary CTA |
| `--crimson-seal` | `#C94038` | Contradiction alert wax-seal, suspicion spike, accusation confirmation |
| `--stage-chalk` | `#E6E2D8` | Primary playscript dialogue on dark stage |
| `--muted-chalk` | `#9BA3B0` | Stage directions, timestamps, quiet metadata |

### Typography (`next/font/google`)
- **Display & Playscript (`--font-serif`)**: `Fraunces` (weights 400, 600, 700; italic for stage directions). Line length capped at `<= 66ch`, `line-height: 1.65`.
- **Interface Controls (`--font-sans`)**: `IBM Plex Sans` (weights 400, 500, 600). Sentence case only—no ALL-CAPS labels.
- **Ledger Timestamps & Puzzle Dials (`--font-mono`)**: `IBM Plex Mono` (weights 400, 500). Used ONLY for turn numbers (`Turn 04`), clock logs (`02:14 GMT`), and lock/cipher controls.

---

## 3. Screen Layouts

### A. Theater Marquee / Landing (`/`)
Zero marketing hero bloat. Visitors land directly on the **Playbill Marquee** and can start playing within 3 seconds.

```text
+-----------------------------------------------------------------------+
|  Step Theater                                     [Live · Step 5]     |
|  Interactive mystery stage directed in real time by Step 5.           |
+-----------------------------------------------------------------------+
|                                                                       |
|  +-------------------------------+  +-------------------------------+ |
|  |  [Custom SVG Playbill Art]    |  |  [Custom SVG Playbill Art]    | |
|  |  The Last Signal on Deck 4    |  |  The Velvet Auction           | |
|  |  1989 · North Atlantic Cable  |  |  Vienna · 4-Minute Blackout   | |
|  |  3 suspects · 5 min           |  |  3 suspects · 5 min           | |
|  |  [Enter Stage]                |  |  [Enter Stage]                | |
|  +-------------------------------+  +-------------------------------+ |
|                                                                       |
|  +------------------------------------------------------------------+ |
|  | Stage your own mystery in one sentence                           | |
|  | [e.g. A poisoned espresso during a chess tiebreak in Prague... ] | |
|  | Sparks: [Orbital Greenhouse] [Night Train] [Museum Vault] [Forge]| |
|  +------------------------------------------------------------------+ |
+-----------------------------------------------------------------------+
```

### B. Live Stage & Evidence Ledger (`/play/[sessionId]`)
Desktop uses an asymmetric **62% Stage / 38% Evidence Ledger** split (`>= 1024px`). Mobile collapses the Evidence Ledger into a bottom sheet with an unread clue counter.

```text
+-----------------------------------------------------------------------+
| <- Playbill | The Last Signal on Deck 4 | Turn 03 / 15 | Accuse | SFX |
+--------------------------------------------+--------------------------+
|                                            | EVIDENCE LEDGER          |
|  +--------------------------------------+  |                          |
|  |  GENERATIVE ATMOSPHERIC STAGE (SVG)  |  | [Clues (4)] [Statements] |
|  |  Dynamic mood lighting, rain/fog/    |  |                          |
|  |  sonar/gallery cues, suspect portrait|  | +----------------------+ |
|  |  silhouette & composure ring         |  | | Ivory Clue Slip      | |
|  +--------------------------------------+  | | Burnt Log Page       | |
|                                            | | "02:14 hatch opened" | |
|  [Stage Direction — italic muted chalk]    | | [Select to Present]  | |
|  Rain hammers the porthole. Chief Engineer | +----------------------+ |
|  Voss keeps his hand inside his oilskin.   |                          |
|                                            | +----------------------+ |
|  VOSS                                      | | Ivory Clue Slip      | |
|  "I never left the boiler room past two."  | | Salt-Corroded Key    | |
|                                            | +----------------------+ |
|  [Optional Interactive Puzzle Card]        |                          |
|  (e.g. 4-digit Lock / Morse Decoder /      | Contradictions Found: 1  |
|   Redacted Document Highlighter)           | • Voss vs. Burnt Log     |
|                                            |                          |
|  Choices:                                  |                          |
|  (1) Press Voss on the 02:14 pressure drop |                          |
|  (2) Inspect the severed repeater cable    |                          |
|  ----------------------------------------- |                          |
|  [Ask a suspect or confront...]            |                          |
|  [Presenting: Burnt Log Page x] [Act]      |                          |
+--------------------------------------------+--------------------------+
```

---

## 4. Signature Interaction Choreography

1. **Present Evidence → Contradiction Flash**:
   - Clicking any ivory Clue Card in the Evidence Ledger attaches it as an amber pill (`Presenting: Burnt Log Page`) to the action bar.
   - When Step 5 confirms the presented clue contradicts a suspect's statement or hidden alibi:
     - A crisp `280ms` crimson wax-seal stamp (`Contradiction Verified`) settles at the top-right of the stage viewport.
     - Optional Web Audio synthesizer plays a subtle low brass/chord stinger (respects `SFX` toggle and `prefers-reduced-motion`).
     - The suspect's composure bar animates downward; the verified contradiction locks permanently into the Ledger.
2. **Interactive Puzzle States (Not Just Choices)**:
   - Each flagship case includes at least one **tactile inline puzzle widget** rendered directly inside the Stage when unlocked:
     - **Case 1**: **Deck 4 Logbook / Redacted Signal Inspector** — player toggles frequency/timestamp filters or enters a 4-character deck code derived from clues to unlock the hidden telemetry clue.
     - **Case 2**: **Gallery Fuse-Box / Timeline Pinboard** — player matches the 4-minute blackout window (`21:08–21:12`) against entry badge logs to unlock the forged-frame provenance clue.
3. **Final Accusation Curtain Call**:
   - At any point after discovering >= 1 contradiction (or when clicking `Accuse`), the player opens a clean **Accusation Modal**: pick Suspect + Supporting Clue(s) + Motive sentence.
   - Step 5 grades the accusation against `hiddenTruth`, renders a cinematic **Verdict Playbill** (Solved / Partial / Cold Case) showing every uncovered vs. missed contradiction, with one-click replay or link back to the Marquee.

---

## 5. Three Flagship Cases (Complete Built-In Content)

### Case 1: *The Last Signal on Deck 4*
- **Setting**: November 1989, aboard cable-repair vessel *CS Meridian* in the North Atlantic. The transatlantic fiber trunk was cleanly cut at `02:14 GMT` during a squall.
- **Suspects**:
  1. **Henrik Voss** (Chief Engineer) — claims he stayed in the engine room from `01:30` to `03:00`; actually slipped up to Deck 4 using the service lift to sever the splice before an audit could expose his rigged ballast logs.
  2. **Dr. Clara Lind** (Optics Specialist) — claims she was recalibrating the OTDR laser in the dry lab; actually hid a duplicate tape of the traffic spike because she suspected corporate espionage (red herring, not the saboteur).
  3. **Mateo Ruiz** (Night Watchman) — claims the Deck 4 hatch alarm never sounded; actually muted the buzzer for 10 minutes to smoke on the leeward catwalk (guilty of negligence, holds the key timing clue).
- **Hidden Truth & Winning Contradictions**:
  - **C1**: Voss claims he never left the engine room after `01:30`, contradicted by **Burnt Lift Relay Slip** (`02:11` lift draw from Engine Deck → Deck 4).
  - **C2**: Voss claims the cable failed from storm tension, contradicted by **Micro-Shear Cut Photo** (45-degree thermal cutter bevel, only available in Chief Engineer's locked cage).
  - **Puzzle**: **Relay Override Dial** (4-digit code `0214` / derived from OTDR spike timestamp in Clue 2) unlocks **Locked Cutter Cage Inventory**.

### Case 2: *The Velvet Auction*
- **Setting**: Present-day Vienna, a private penthouse preview before midnight bidding. A small Vermeer study was swapped for a wet-varnish replica during a 4-minute power blackout (`21:08–21:12`).
- **Suspects**:
  1. **Elena Kovacs** (Chief Restorer) — claims she never touched the frame after `20:00`; actually swapped the canvas during the blackout using UV-curing varnish to settle her gallery's hidden debt.
  2. **Julian Mercer** (Tech Collector) — claims he stayed on the terrace on a phone call; actually bribed a guard to sneak a high-res scanner near the painting earlier (red herring).
  3. **Soren Lindqvist** (Security Director) — claims the fuse box in the east corridor tripped by overload; actually left the maintenance key unattended in the coat check.
- **Hidden Truth & Winning Contradictions**:
  - **C1**: Elena claims she hadn't handled fresh varnish all evening, contradicted by **UV Lamp Smudge Swab** (fresh resin glow on the velvet rope clasp she adjusted at `21:13`).
  - **C2**: Elena claims the east corridor was locked from inside, contradicted by **Coat-Check Tag #19** (her scarf returned with brass fuse-box dust matching Soren's missing key).
  - **Puzzle**: **Blackout Fuse-Box Sequence** (aligning 3 breaker switches matching the `21:08` vault circuit map) unlocks **Backstage Service Door Log**.

### Case 3: *Midnight on the Orient Sleeper* (`train_noir`)
- **Setting**: December 1968, snowbound Zurich Sleeper Express. Diplomatic courier Anton Vane collapses inside Compartment 4 during an unscheduled 01:17 Alpine halt.
- **Suspects**: **Élise Moreau** (Diplomatic Attaché), **Dr. Viktor Haas** (Ship's Physician / Passenger), **Jakob Steiner** (Sleeping-Car Conductor).
- **Puzzle**: **UV Redacted Document Inspector** (`redacted_doc`, code `0417` assembled from the two-digit carriage stamp `04` and two-digit stop minute `17`) unlocks the rewritten manifest proof.
