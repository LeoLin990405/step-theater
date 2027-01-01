import { ImageResponse } from "next/og";
import { OpenGraphPlaybill } from "../components/OpenGraphPlaybill";

export const alt = "Step Theater — Every clue is a cue. An interactive noir mystery stage directed by Step 5.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(<OpenGraphPlaybill />, size);
}
