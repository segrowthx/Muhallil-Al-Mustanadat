import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";

/**
 * S20 · Generic 404. Every unknown route — including /login, /register, /admin —
 * lands here with a 404 status (test T-20). There are no auth or admin routes.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-app p-6 text-center">
      <Wordmark />
      <h2 className="mt-4 text-display text-ink">Page not found</h2>
      <p className="max-w-sm text-body text-ink-2">This page doesn&apos;t exist. Return to your document workspace.</p>
      <Link
        href="/"
        className="inline-flex min-h-8 items-center justify-center rounded-md bg-accent px-4 py-2 text-label text-on-accent transition-colors hover:bg-accent-hover"
      >
        Back to workspace
      </Link>
    </main>
  );
}
