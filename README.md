# Step Theater

> **StepUp Hackathon 2026** · Games & Interactive Experiences Track  
> Built with **Step Code** · Powered by **Step 5**

**Step Theater** is a structured-state interactive mystery & narrative web theater powered by Step 5.

Instead of a plain chatbot text adventure, every turn is compiled through a **Typed State Runtime** (`Scene`, `Dialogue`, `Choice`, `Evidence`, `Contradiction`, `InteractivePuzzle`) backed by a deterministic continuity ledger. Step 5 acts as a real-time **Narrative Director**—tracking hidden truths, suspect alibis, clues, and motives across 15+ turns to detect contradictions and dynamically branch scenes and endings.

## Planned Hackathon Deliverables (Dec 31 – Jan 8)

- **First 48 Hours**: Benchmark Step 5 JSON-schema adherence and multi-turn state continuity (clue graph, NPC memory, contradiction checks) via Step Code Desktop, and ship a playable vertical slice.
- **By Jan 6 (Midpoint Demo)**: Live playable web theater featuring:
  1. **2 Polished Flagship Cases** — zero-login, instant-play interactive mystery episodes with atmospheric stage visuals, clue board, and live suspect interrogation.
  2. **1-Click Episode Forge** — enter a 1-sentence premise and have Step 5 compile a fresh playable cast, clue graph, and branching mystery on the fly.
- **By Jan 8 (Final)**: Polish audio/visual transitions, edge-case guards, and full walkthrough demo.

## Architecture (Planned)

- **Frontend / Runtime**: Next.js + React + Tailwind CSS (lightweight instant-play web theater)
- **Typed State Schema**: Zod-validated state transitions (`Scene`, `Choice`, `Clue`, `Puzzle`, `Ending`)
- **AI Director**: Step 5 API (`platform.stepfun.ai`) for structured state generation, suspect cross-examination, contradiction verification, and 1-sentence episode compilation
- **Development Workflow**: Built end-to-end with Step Code Desktop / CLI

## License

MIT
