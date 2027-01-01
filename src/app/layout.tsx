import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
  display: "swap",
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const socialTitle = "Step Theater — Every clue is a cue.";
const socialDescription =
  "Question the cast, present evidence, solve mechanisms, and make your accusation in a living noir mystery directed by Step 5.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Step Theater",
    template: "%s · Step Theater",
  },
  description: "An interactive mystery stage directed in real time by Step 5.",
  openGraph: {
    title: socialTitle,
    description: socialDescription,
    url: "/",
    siteName: "Step Theater",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Step Theater noir playbill preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: socialTitle,
    description: socialDescription,
    images: ["/twitter-image"],
  },
};

export const viewport: Viewport = {
  themeColor: "#12151C",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${fraunces.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable}`}>
        {children}
      </body>
    </html>
  );
}
