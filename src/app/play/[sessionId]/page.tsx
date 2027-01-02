"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { StageShell } from "../../../components/StageShell";
import { loadSessionAsync } from "../../../lib/session-idb";
import type { StoredSession } from "../../../lib/storage";

export default function PlayPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId;
  const [session, setSession] = useState<StoredSession | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!sessionId) {
      setSession(null);
      return;
    }
    void loadSessionAsync(sessionId).then((loaded) => {
      if (active) setSession(loaded);
    });
    return () => {
      active = false;
    };
  }, [sessionId]);

  if (session === undefined) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-stage-ink px-6 text-stage-chalk">
        <p className="font-serif text-2xl">Raising the curtain...</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-stage-ink px-6 text-stage-chalk">
        <div className="max-w-lg border border-stage-line bg-stage-surface p-8 text-center">
          <h1 className="font-serif text-3xl">This session is no longer in the ledger</h1>
          <p className="mt-3 leading-relaxed text-muted-chalk">
            The saved case may have been cleared or corrupted. Return to the playbill to start a fresh session.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block bg-amber-spot px-5 py-2.5 font-medium text-stage-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
          >
            Return to playbill
          </Link>
        </div>
      </main>
    );
  }

  return <StageShell session={session} />;
}
