'use client';

import Link from 'next/link';
import Navbar from '@/components/Navbar';

// Public, unauthenticated pages for Privacy Policy / Terms of Service / Cookie Policy —
// the same copy already shown in Settings > Additional Resources (via useTranslation's
// privacyContent/tosContent/cookieContent keys), but reachable with no login wall. App
// Store Connect and Google Play Console both require a publicly-accessible Privacy
// Policy URL at submission; the settings modal alone (gated behind `/settings`, a
// protected route per publicPaths.ts) didn't satisfy that.
export default function LegalPageContent({ title, content }: { title: string; content: string }) {
    return (
        <div className="min-h-dvh bg-zinc-950 text-white">
            <Navbar />
            <main className="w-full mx-auto max-w-3xl px-4 py-12">
                <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">
                    ← Gamelogd
                </Link>
                <h1 className="mt-4 mb-6 text-3xl font-bold">{title}</h1>
                <p className="whitespace-pre-line leading-relaxed text-zinc-300">{content}</p>
            </main>
        </div>
    );
}
