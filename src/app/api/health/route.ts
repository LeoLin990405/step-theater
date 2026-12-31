import { getRuntimeConfig } from "../../../lib/config";
import { jsonResponse } from "../../../lib/api-utils";

export const runtime = "nodejs";

export function GET() {
  const config = getRuntimeConfig();
  let baseUrlHost = "unknown";
  try {
    baseUrlHost = new URL(config.baseUrl).host;
  } catch {
    baseUrlHost = "unknown";
  }

  return jsonResponse({
    ok: true,
    mode: config.mode,
    model: config.model,
    baseUrlHost,
    configured: Boolean(config.apiKey),
  });
}
