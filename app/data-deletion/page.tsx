import type { Metadata } from "next";

export const metadata: Metadata = { title: "Data deletion", robots: { index: false } };

export default async function DataDeletion({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <h1 className="font-display text-[28px] font-semibold tracking-[-0.02em]">Instagram data deletion</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
        When you remove Vigor from your Instagram settings or ask us to delete your data, we delete your Instagram connection,
        its access token and the follower demographics it gave us straight away. Your public profile stats stay on your Vigor profile
        until you delete your account.
      </p>
      {code && <p className="mt-6 rounded-[14px] bg-ok-bg px-4 py-3 text-[14px] text-ok">Request {code}: your Instagram data has been deleted.</p>}
    </main>
  );
}
