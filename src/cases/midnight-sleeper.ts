import { CaseBlueprintSchema } from "../lib/schema";

export const midnightSleeper = CaseBlueprintSchema.parse({
  id: "midnight-sleeper",
  title: "Midnight on the Orient Sleeper",
  subtitle: "1968 · Zurich Sleeper Express",
  setting:
    "December 1968. A snowdrift has stopped the Orient Sleeper between Bern and Zurich. In carriage four, diplomatic courier Anton Vane is dead beside an untouched brandy glass, and the manifest in his case has been rewritten in invisible ink.",
  premise:
    "A diplomatic courier is murdered aboard a snowbound 1968 sleeper train, and a UV-altered manifest hides the killer's route through the carriage.",
  theme: "train_noir",
  maxTurns: 15,
  openingScene: {
    mood: "storm",
    locationLabel: "Orient Sleeper · Carriage 4",
    stageDirection:
      "Snow lashes the dark windows. The engine ticks as it cools, and somewhere beyond the door a silk scarf catches on a brass latch.",
    speakerId: "narrator",
    speakerName: "Narrator",
    dialogue:
      "At 01:17 the train stopped. By 01:18, everyone in the sleeper had an alibi — and someone had begun rewriting the manifest.",
    unlockedClueIds: [],
    puzzleTriggered: false,
    composureDeltas: [],
    choices: [
      {
        id: "open_elise",
        label: "Question Attaché Élise Moreau",
        targetSuspectId: "suspect_elise",
        suggestedClueId: "clue_dining_receipt",
      },
      {
        id: "open_jakob",
        label: "Ask Conductor Keller about the carriage key",
        targetSuspectId: "suspect_jakob",
        suggestedClueId: "clue_conductor_key",
      },
    ],
  },
  suspects: [
    {
      id: "suspect_elise",
      name: "Élise Moreau",
      role: "French Diplomatic Attaché",
      portraitSeed: "elise-scarf",
      initialComposure: 84,
      publicAlibi:
        "Élise says she remained in the dining car from 23:40 until the train stopped, ordering coffee and never entering carriage four.",
      secretTruth:
        "Élise left the dining car at 01:12 with two brandies, entered carriage four, poisoned Anton Vane, and used invisible ink to alter the manifest before returning.",
      motive:
        "Vane had proof that Élise sold duplicate diplomatic seals. The manifest would have exposed the sale when the train reached Zurich.",
    },
    {
      id: "suspect_jakob",
      name: "Jakob Keller",
      role: "Swiss Conductor",
      portraitSeed: "jakob-cap",
      initialComposure: 61,
      publicAlibi:
        "Jakob says the carriage corridor stayed sealed and the only brass key remained on his belt until the train stopped.",
      secretTruth:
        "Jakob left his carriage key on the dining-car hook to help a porter, giving Élise a brief opportunity to enter carriage four.",
      motive:
        "He hid the missing key because a disciplinary report would have cost him the pension he had spent thirty years earning.",
    },
    {
      id: "suspect_lucien",
      name: "Lucien Renaud",
      role: "Belgian Journalist",
      portraitSeed: "lucien-spectacles",
      initialComposure: 57,
      publicAlibi:
        "Lucien says he typed dispatches in compartment seven all night and did not approach the diplomatic carriage.",
      secretTruth:
        "Lucien slipped toward carriage four to photograph the manifest for an exclusive story, but fled when he heard Vane collapse.",
      motive:
        "He wanted the manifest photograph to reveal a European espionage ring and secure his career with a front-page scoop.",
    },
  ],
  clues: [
    {
      id: "clue_snowstop",
      title: "Snowstop Clock",
      summary:
        "The engine log fixes the snowstop at 01:17. No one could have entered or left the train after the drift blocked the line.",
      location: "Driver's cab log",
      startsUnlocked: true,
    },
    {
      id: "clue_uv_manifest",
      title: "UV-Reactive Manifest",
      summary:
        "Black redaction bars cover four manifest lines. Under UV light they reveal invisible carriage, time, witness, and date stamps.",
      location: "Anton Vane's document case",
      startsUnlocked: true,
    },
    {
      id: "clue_dining_receipt",
      title: "Dining-Car Service Chit",
      summary:
        "A waiter's chit records two brandies ordered under Élise's name at 01:09 and carried toward carriage four at 01:12.",
      location: "Dining-car service desk",
      startsUnlocked: true,
      contradicts: {
        suspectId: "suspect_elise",
        claimKeyword: "never left the dining car before the train stopped",
      },
    },
    {
      id: "clue_manifest_rewrite",
      title: "Rewritten Carriage Seal",
      summary:
        "The UV traces prove the manifest's carriage number was changed from 04 to 07 in Élise's diplomatic hand.",
      location: "Diplomatic document case",
      startsUnlocked: false,
    },
    {
      id: "clue_scarf_fiber",
      title: "Crimson Silk Fiber",
      summary:
        "A crimson silk fiber caught on carriage four's broken latch matches the scarf Élise wore in the dining car.",
      location: "Carriage 4 brass latch",
      startsUnlocked: false,
      contradicts: {
        suspectId: "suspect_elise",
        claimKeyword: "never entered carriage four",
      },
    },
    {
      id: "clue_conductor_key",
      title: "Conductor's Clean Key",
      summary:
        "Jakob's brass key carries no poison or ink residue, but a dining-car hook proves it was briefly left unattended.",
      location: "Dining-car cloak hook",
      startsUnlocked: false,
    },
  ],
  puzzle: {
    id: "puzzle_uv_manifest",
    title: "UV Redacted Document Inspector",
    prompt:
      "Switch on the UV lamp and read the manifest's invisible stamps. Enter the two-digit carriage number followed by the two-digit minute the train stopped.",
    kind: "redacted_doc",
    solution: "0417",
    hintClueId: "clue_uv_manifest",
    unlocksClueId: "clue_manifest_rewrite",
    redactedLines: [
      {
        id: "manifest_carriage",
        text: "Courier: Anton Vane · diplomatic pouch · Geneva authority",
        hiddenStamp: "CARRIAGE 04",
      },
      {
        id: "manifest_stop",
        text: "Customs hold released · Zurich terminal receiving desk",
        hiddenStamp: "STOPPED 01:17",
      },
      {
        id: "manifest_witness",
        text: "Witness: E. Moreau · seal observed intact",
        hiddenStamp: "MOREAU",
      },
      {
        id: "manifest_date",
        text: "Return authority · Bern · winter schedule",
        hiddenStamp: "04 DEC 1968",
      },
    ],
  },
  hiddenTruth: {
    culpritId: "suspect_elise",
    realMotive:
      "Élise killed Vane to stop him from exposing her sale of duplicate diplomatic seals.",
    methodSummary:
      "She took Jakob's unattended key, entered carriage four at 01:12, poisoned Vane's brandy, and rewrote the manifest under UV-reactive ink before the 01:17 snowstop.",
    keyContradictions: [
      {
        id: "c1_elise_service",
        suspectId: "suspect_elise",
        clueId: "clue_dining_receipt",
        summary: "The service chit places Élise outside the dining car with brandy for carriage four.",
      },
      {
        id: "c2_elise_fiber",
        suspectId: "suspect_elise",
        clueId: "clue_scarf_fiber",
        summary: "The crimson silk fiber disproves Élise's claim that she never entered carriage four.",
      },
    ],
  },
});
