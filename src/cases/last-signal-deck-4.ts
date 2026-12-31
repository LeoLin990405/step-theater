import { CaseBlueprintSchema } from "../lib/schema";

export const lastSignalDeck4 = CaseBlueprintSchema.parse({
  id: "last-signal-deck-4",
  title: "The Last Signal on Deck 4",
  subtitle: "1989 · North Atlantic Cable",
  setting:
    "November 1989. Aboard the cable-repair vessel CS Meridian, the transatlantic fiber trunk has been cleanly cut at 02:14 GMT during a squall. The ship is eight hours from port and someone on board has made sure the evidence will vanish with the tide.",
  premise:
    "A saboteur cuts the Atlantic cable during a storm and uses the rescue window to hide the audit that would have exposed them.",
  theme: "maritime_noir",
  maxTurns: 15,
  openingScene: {
    mood: "storm",
    locationLabel: "CS Meridian · Deck 4",
    stageDirection:
      "Rain needles the portholes. Somewhere below, the severed repeater gives one last electrical sigh.",
    speakerId: "narrator",
    speakerName: "Narrator",
    dialogue:
      "At 02:14 GMT, the ship lost the Atlantic. By 02:15, every clock on Deck 4 had become a suspect.",
    unlockedClueIds: [],
    puzzleTriggered: false,
    composureDeltas: [],
    choices: [
      {
        id: "open_voss",
        label: "Question Chief Engineer Voss",
        targetSuspectId: "suspect_voss",
        suggestedClueId: "clue_burnt_relay",
      },
      {
        id: "open_lind",
        label: "Ask Dr. Lind about the OTDR trace",
        targetSuspectId: "suspect_lind",
        suggestedClueId: "clue_otdr_spike",
      },
    ],
  },
  suspects: [
    {
      id: "suspect_voss",
      name: "Henrik Voss",
      role: "Chief Engineer",
      portraitSeed: "voss-anchor",
      initialComposure: 82,
      publicAlibi:
        "Voss says he remained in the engine room from 01:30 to 03:00, monitoring ballast pressure and never touching the Deck 4 controls.",
      secretTruth:
        "At 02:11 Voss rode the service lift to Deck 4 and used a thermal micro-shear cutter from his locked cage to sever the fiber splice before the morning audit.",
      motive:
        "The audit would prove that Voss falsified ballast logs to conceal an unstable repair contract and personal kickbacks.",
    },
    {
      id: "suspect_lind",
      name: "Dr. Clara Lind",
      role: "Optics Specialist",
      portraitSeed: "lind-prism",
      initialComposure: 68,
      publicAlibi:
        "Lind says she was recalibrating the OTDR laser in the dry lab and saw nothing unusual until the trunk went dark.",
      secretTruth:
        "Lind hid a duplicate traffic-spike tape because it implicated a corporate espionage partner, but she did not cut the cable.",
      motive:
        "She feared the investigation would expose her side deal selling raw traffic metadata to a private intelligence broker.",
    },
    {
      id: "suspect_ruiz",
      name: "Mateo Ruiz",
      role: "Night Watchman",
      portraitSeed: "ruiz-compass",
      initialComposure: 55,
      publicAlibi:
        "Ruiz insists the Deck 4 hatch alarm never sounded and that he walked the leeward catwalk every ten minutes.",
      secretTruth:
        "Ruiz muted the hatch buzzer for ten minutes to smoke on the catwalk, giving the saboteur a silent route to the cable.",
      motive:
        "He wanted to avoid a disciplinary report for smoking near the fuel stores and hid the missing relay as a result.",
    },
  ],
  clues: [
    {
      id: "clue_burnt_relay",
      title: "Burnt Lift Relay Slip",
      summary:
        "A heat-curled relay slip logs a service-lift draw from Engine Deck to Deck 4 at 02:11 GMT.",
      location: "Deck 4 service lift",
      startsUnlocked: true,
      contradicts: {
        suspectId: "suspect_voss",
        claimKeyword: "never left the engine room after 01:30",
      },
    },
    {
      id: "clue_otdr_spike",
      title: "OTDR 02:14 Spike",
      summary:
        "The OTDR trace shows an instantaneous 02:14 interruption, not the slow fracture expected from storm strain.",
      location: "Dry lab instrument bench",
      startsUnlocked: true,
    },
    {
      id: "clue_micro_shear",
      title: "Micro-Shear Cut Photo",
      summary:
        "A cage inventory printout and macro photo show a 45-degree thermal-cutter bevel from the Chief Engineer's locked locker.",
      location: "Chief Engineer's cutter cage",
      startsUnlocked: false,
      contradicts: {
        suspectId: "suspect_voss",
        claimKeyword: "the cable failed from storm tension",
      },
    },
    {
      id: "clue_ballast_log",
      title: "Rewritten Ballast Log",
      summary:
        "Three ballast pages were rewritten in Voss's hand after the original pressure readings were flagged by the harbor auditor.",
      location: "Engine room chart table",
      startsUnlocked: false,
    },
    {
      id: "clue_smoke_buzzer",
      title: "Muted Hatch Buzzer",
      summary:
        "A cigarette-charred wedge holds the Deck 4 hatch buzzer open; Ruiz's oilskin carries the same brass shavings.",
      location: "Leeward catwalk hatch",
      startsUnlocked: false,
    },
    {
      id: "clue_deck4_manifest",
      title: "Deck 4 Access Manifest",
      summary:
        "The paper manifest lists Voss at 02:09, but the lift relay and a greasy glove print place him on Deck 4 two minutes later.",
      location: "Bridge archive drawer",
      startsUnlocked: false,
    },
  ],
  puzzle: {
    id: "puzzle_relay_override",
    title: "Relay Override Dial",
    prompt:
      "Enter the four-digit GMT timestamp from the OTDR spike to override the cutter-cage relay.",
    kind: "code_lock",
    solution: "0214",
    hintClueId: "clue_otdr_spike",
    unlocksClueId: "clue_micro_shear",
  },
  hiddenTruth: {
    culpritId: "suspect_voss",
    realMotive:
      "Voss cut the cable to destroy evidence of rigged ballast logs before a dawn audit could expose his kickback scheme.",
    methodSummary:
      "He rode the service lift at 02:11, muted nothing himself, and severed the splice with a locked thermal micro-shear cutter at 02:14.",
    keyContradictions: [
      {
        id: "c1_voss_lift",
        suspectId: "suspect_voss",
        clueId: "clue_burnt_relay",
        summary: "The lift relay places Voss on Deck 4 despite his engine-room alibi.",
      },
      {
        id: "c2_voss_shear",
        suspectId: "suspect_voss",
        clueId: "clue_micro_shear",
        summary: "The cutter photo disproves Voss's claim that storm tension cut the cable.",
      },
    ],
  },
});
