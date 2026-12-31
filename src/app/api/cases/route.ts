import { listFlagshipSummaries } from "../../../cases";
import { jsonResponse } from "../../../lib/api-utils";

export const runtime = "nodejs";

export function GET() {
  return jsonResponse({ cases: listFlagshipSummaries() });
}
