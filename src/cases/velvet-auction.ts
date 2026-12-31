import { CaseBlueprintSchema } from "../lib/schema";

export const velvetAuction = CaseBlueprintSchema.parse({
  id: "velvet-auction",
  title: "The Velvet Auction",
  subtitle: "Vienna · 4-Minute Blackout",
  setting:
    "Present-day Vienna. In a penthouse overlooking the Danube, a private preview ends four minutes before midnight bidding. A small Vermeer study has been swapped for a wet-varnish replica during a precisely timed blackout.",
  premise:
    "During a four-minute blackout at a Vienna auction preview, a Vermeer study is replaced with a wet-varnish replica.",
  theme: "gallery_noir",
  maxTurns: 15,
  openingScene: {
    mood: "velvet",
    locationLabel: "Vienna · Penthouse Gallery",
    stageDirection:
      "The emergency lamps glow against burgundy velvet. Wet varnish hangs in the air like a second, invisible painting.",
    speakerId: "narrator",
    speakerName: "Narrator",
    dialogue:
      "At 21:12 the lights returned. The guests returned with them. The Vermeer did not.",
    unlockedClueIds: [],
    puzzleTriggered: false,
    composureDeltas: [],
    choices: [
      {
        id: "open_elena",
        label: "Question Restorer Elena Kovacs",
        targetSuspectId: "suspect_elena",
        suggestedClueId: "clue_uv_smudge",
      },
      {
        id: "open_soren",
        label: "Ask Soren about the fuse box",
        targetSuspectId: "suspect_soren",
        suggestedClueId: "clue_blackout_log",
      },
    ],
  },
  suspects: [
    {
      id: "suspect_elena",
      name: "Elena Kovacs",
      role: "Chief Restorer",
      portraitSeed: "elena-frame",
      initialComposure: 84,
      publicAlibi:
        "Elena says she never touched the frame after 20:00 and spent the blackout beside the terrace doors.",
      secretTruth:
        "Elena swapped the canvas during the blackout, using UV-curing varnish and a service door to settle her gallery's hidden debt.",
      motive:
        "A private creditor was about to foreclose her gallery; the original study was already promised to an off-book buyer.",
    },
    {
      id: "suspect_julian",
      name: "Julian Mercer",
      role: "Tech Collector",
      portraitSeed: "julian-lens",
      initialComposure: 70,
      publicAlibi:
        "Julian says he stayed on the terrace throughout a private phone call and entered only after the lights returned.",
      secretTruth:
        "Julian bribed a guard to bring a high-resolution scanner near the painting earlier, but the scanner was not used for the swap.",
      motive:
        "He wanted a digital master of the Vermeer to sell reproductions without sharing the proceeds with the auction house.",
    },
    {
      id: "suspect_soren",
      name: "Soren Lindqvist",
      role: "Security Director",
      portraitSeed: "soren-key",
      initialComposure: 58,
      publicAlibi:
        "Soren says the east-corridor fuse box tripped from an overload and that the maintenance key never left his belt.",
      secretTruth:
        "Soren left the maintenance key unattended at the coat check, giving Elena a silent route through the service corridor.",
      motive:
        "He took a side payment to disable a camera and could not afford to admit that his negligence enabled the theft.",
    },
  ],
  clues: [
    {
      id: "clue_uv_smudge",
      title: "UV Lamp Smudge Swab",
      summary:
        "Fresh resin glows on the velvet-rope clasp Elena adjusted at 21:13, matching the replica's UV-curing varnish.",
      location: "East gallery velvet rope",
      startsUnlocked: true,
      contradicts: {
        suspectId: "suspect_elena",
        claimKeyword: "had not handled fresh varnish all evening",
      },
    },
    {
      id: "clue_blackout_log",
      title: "21:08 Blackout Log",
      summary:
        "The building controller isolates the vault circuit from 21:08 to 21:12; the east corridor remains on emergency power.",
      location: "Security console",
      startsUnlocked: true,
    },
    {
      id: "clue_coat_tag",
      title: "Coat-Check Tag #19",
      summary:
        "Elena's returned scarf carries brass fuse-box dust matching the missing maintenance key Soren left at the coat check.",
      location: "Ground-floor coat check",
      startsUnlocked: false,
      contradicts: {
        suspectId: "suspect_elena",
        claimKeyword: "the east corridor was locked from inside",
      },
    },
    {
      id: "clue_service_log",
      title: "Backstage Service Door Log",
      summary:
        "A service-door reader records Elena's staff badge at 21:09 and again at 21:11, inside the four-minute blackout.",
      location: "Backstage fuse box",
      startsUnlocked: false,
    },
    {
      id: "clue_scanner_fiber",
      title: "Scanner Glass Fiber",
      summary:
        "A synthetic fiber on the terrace matches Julian's scanner cuff, proving he copied the painting but not that he moved it.",
      location: "Terrace balustrade",
      startsUnlocked: false,
    },
    {
      id: "clue_varnish_ledger",
      title: "Gallery Varnish Ledger",
      summary:
        "Elena signed out UV-curing resin under her gallery's account three days before the preview, then concealed the entry.",
      location: "Restorer's workroom",
      startsUnlocked: false,
    },
  ],
  puzzle: {
    id: "puzzle_blackout_sequence",
    title: "Blackout Fuse-Box Sequence",
    prompt:
      "Read the 21:08 Blackout Log and match its circuit states: Main ON, Vault OFF, East Corridor Emergency ON.",
    kind: "switch_board",
    solution: "101",
    hintClueId: "clue_blackout_log",
    unlocksClueId: "clue_service_log",
  },
  hiddenTruth: {
    culpritId: "suspect_elena",
    realMotive:
      "Elena swapped the study to satisfy an off-book buyer and keep her indebted gallery open.",
    methodSummary:
      "She used Soren's unattended key, entered through the service corridor at 21:09, and swapped the canvas under UV-curing varnish before 21:12.",
    keyContradictions: [
      {
        id: "c1_elena_varnish",
        suspectId: "suspect_elena",
        clueId: "clue_uv_smudge",
        summary: "Fresh varnish on Elena's clasp disproves her claim that she handled none all evening.",
      },
      {
        id: "c2_elena_key",
        suspectId: "suspect_elena",
        clueId: "clue_coat_tag",
        summary: "The scarf's fuse-box dust ties Elena to the service route she claimed was locked.",
      },
    ],
  },
});
