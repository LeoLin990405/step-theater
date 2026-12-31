import { CaseFromTokenRequestSchema } from "../../../../lib/api-schemas";
import { ApiError, handleApiError, jsonResponse, parseRequest, readJson } from "../../../../lib/api-utils";
import { InvalidCaseTokenError, unsealBlueprint } from "../../../../lib/sealed-token";
import { projectPublicCase } from "../../../../lib/schema";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = parseRequest(CaseFromTokenRequestSchema, await readJson(request));
    let blueprint;
    try {
      blueprint = unsealBlueprint(input.caseToken);
    } catch (error) {
      if (error instanceof InvalidCaseTokenError) {
        throw new ApiError("INVALID_CASE_TOKEN", "The case token is invalid or tampered", 400);
      }
      throw error;
    }

    return jsonResponse({ ok: true, caseView: projectPublicCase(blueprint) });
  } catch (error) {
    return handleApiError(error);
  }
}
