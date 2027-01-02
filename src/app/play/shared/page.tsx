"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicCaseView } from "../../../lib/schema";
import { commitSessionAtomic } from "../../../lib/session-idb";
import { createStoredSession } from "../../../lib/storage";

interface SharedCaseResponse {
  ok: boolean;
  caseView?: PublicCaseView;
  message?: string;
}

export default function SharedEpisodePage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const queryToken = new URLSearchParams(window.location.search).get("token");
    const hashToken = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
    const caseToken = queryToken ?? hashToken;

    if (!caseToken) {
      setError("This shared episode link is missing its sealed case token.");
      return;
    }
    const token = caseToken;

    const controller = new AbortController();

    async function openSharedCase() {
      try {
        const response = await fetch("/api/cases/from-token", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ caseToken: token }),
          signal: controller.signal,
        });
        const payload = (await response.json()) as SharedCaseResponse;
        if (!active) return;
        if (!response.ok || !payload.caseView) {
          throw new Error(payload.message ?? "The shared episode could not be opened.");
        }
        const session = createStoredSession(payload.caseView, token);
        if (!active) return;
        const created = await commitSessionAtomic(session, { mode: "create" });
        if (!active) return;
        if (!created.ok) {
          throw new Error("Browser storage is unavailable. Enable local storage to play this episode.");
        }
        if (active) router.replace(`/play/${session.sessionId}`);
      } catch (caught) {
        if (active && !(caught instanceof Error && caught.name === "AbortError")) {
          setError(caught instanceof Error ? caught.message : "The shared episode could not be opened.");
        }
      }
    }

    void openSharedCase();
    return () => {
      active = false;
      controller.abort();
    };
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-stage-ink px-6 text-stage-chalk">
      {error ? (
        <div className="max-w-lg border border-stage-line bg-stage-surface p-8 text-center">
          <h1 className="font-serif text-3xl">This episode cannot be staged</h1>
          <p className="mt-3 leading-relaxed text-muted-chalk">{error}</p>
          <Link
            href="/"
            className="mt-6 inline-block bg-amber-spot px-5 py-2.5 font-medium text-stage-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
          >
            Return to playbill
          </Link>
        </div>
      ) : (
        <div className="text-center">
          <p className="font-serif text-3xl">Unsealing the shared episode...</p>
          <p className="mt-2 font-mono text-xs text-muted-chalk">Preparing the stage and evidence ledger</p>
        </div>
      )}
    </main>
  );
}
