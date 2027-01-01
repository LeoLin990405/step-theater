import { PuzzleSolveRequestSchema } from "../../../../lib/api-schemas";
import { ApiError, handleApiError, jsonResponse, parseRequest, readJson } from "../../../../lib/api-utils";
import { resolveCase } from "../../../../lib/resolve-case";
import { projectPublicCase, solvePuzzleAttempt } from "../../../../lib/schema";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = parseRequest(PuzzleSolveRequestSchema, await readJson(request));
    const blueprint = resolveCase(input);
    if (input.ledger.caseId !== input.caseId) {
      throw new ApiError("LEDGER_CASE_MISMATCH", "The ledger belongs to a different case", 400);
    }
    if (input.ledger.verdict) {
      throw new ApiError("GAME_FINISHED", "The verdict has already been recorded", 409);
    }

    const solved = input.ledger.puzzleSolved || solvePuzzleAttempt(blueprint.puzzle, input.attempt);
    if (!solved) {
      return jsonResponse({
        ok: true,
        solved: false,
        message: "The mechanism rejects the code. Re-read the evidence and try again.",
      });
    }

    const unlockedClueIds = [...new Set([...input.ledger.unlockedClueIds, blueprint.puzzle.unlocksClueId])];
    const publicView = projectPublicCase(blueprint, unlockedClueIds);
    const unlockedClue = publicView.clues.find((clue) => clue.id === blueprint.puzzle.unlocksClueId);

    return jsonResponse({
      ok: true,
      solved: true,
      ...(unlockedClue ? { unlockedClue } : {}),
      message: "The relay releases. A new piece of evidence slides into the ledger.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
