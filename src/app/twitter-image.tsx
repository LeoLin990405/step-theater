import { ImageResponse } from "next/og";
import { OpenGraphPlaybill } from "../components/OpenGraphPlaybill";

export const alt = "Step Theater — question the cast, present evidence, and accuse.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function TwitterImage() {
  return new ImageResponse(<OpenGraphPlaybill />, size);
}
