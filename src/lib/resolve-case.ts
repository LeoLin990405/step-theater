import { FLAGSHIP_CASES } from "../cases";
import { ApiError } from "./api-utils";
import { InvalidCaseTokenError, unsealBlueprint } from "./sealed-token";
import type { CaseBlueprint } from "./schema";

export interface ResolveCaseInput {
  caseId: string;
  caseToken?: string;
}

export function resolveCase(input: ResolveCaseInput): CaseBlueprint {
  if (input.caseToken) {
    let blueprint: CaseBlueprint;
    try {
      blueprint = unsealBlueprint(input.caseToken);
    } catch (error) {
      if (error instanceof InvalidCaseTokenError) {
        throw new ApiError("INVALID_CASE_TOKEN", "The case token is invalid or tampered", 400);
      }
      throw error;
    }
    if (blueprint.id !== input.caseId) {
      throw new ApiError("CASE_TOKEN_MISMATCH", "The case token does not match the requested case", 400);
    }
    return blueprint;
  }

  const blueprint = FLAGSHIP_CASES.find((item) => item.id === input.caseId);
  if (!blueprint) {
    throw new ApiError("CASE_NOT_FOUND", "The requested case does not exist", 404);
  }
  return blueprint;
}
