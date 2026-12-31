import { handleApiError, jsonResponse } from "../../../../lib/api-utils";
import { resolveCase } from "../../../../lib/resolve-case";
import { projectPublicCase } from "../../../../lib/schema";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const blueprint = resolveCase({ caseId: id });
    return jsonResponse({ caseView: projectPublicCase(blueprint) });
  } catch (error) {
    return handleApiError(error);
  }
}
