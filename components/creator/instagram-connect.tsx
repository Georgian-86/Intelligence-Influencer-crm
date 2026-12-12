/**
 * Instagram Login card on the creator's profile: connect, connected state with disconnect, or a
 * reconnect prompt when the token stopped working. Server component; actions are plain forms.
 */
import { AlertTriangle, BadgeCheck, Lock, RefreshCw } from "lucide-react";
import { InstagramIcon } from "@/components/brand/icons";
import { disconnectInstagram, resyncInstagramInsights } from "@/app/dashboard/actions";
import type { CreatorVM } from "@/app/dashboard/_lib/types";

const NOTICES: Record<string, { tone: "ok" | "warn"; text: string }> = {
  connected: { tone: "ok", text: "Instagram connected. Your audience now shows as Verified to brands." },
  connected_small: { tone: "warn", text: "Instagram connected. Meta only shares audience details once an account has 100 followers, so your numbers stay estimated for now." },
  connected_pending: { tone: "warn", text: "Instagram connected, but we couldn't read your insights yet. We'll try again within a day." },
  synced: { tone: "ok", text: "Insights refreshed from Instagram." },
  sync_failed: { tone: "warn", text: "We couldn't read your insights from Instagram just now. Your last numbers are kept; try Refresh again in a few minutes." },
  disconnected: { tone: "ok", text: "Instagram disconnected. We deleted the insights it gave us." },
  denied: { tone: "warn", text: "You cancelled the Instagram connection. Nothing was changed." },
  expired: { tone: "warn", text: "That connection link expired. Please press Connect Instagram again." },
  personal_account: { tone: "warn", text: "That's a personal Instagram account. Switch it to a Creator or Business account in Instagram settings (it's free), then connect again." },
  claimed: { tone: "warn", text: "That Instagram account is already linked to another creator on Vigor. Contact us if it's yours." },
  unavailable: { tone: "warn", text: "Instagram connection isn't switched on yet. We'll let you know when it is." },
  failed: { tone: "warn", text: "Something went wrong connecting Instagram. Please try again in a minute." },
};

const ago = (iso: string | null) => {
  if (!iso) return null;
  const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export function InstagramConnect({ c, notice }: { c: Pick<CreatorVM, "igConnection" | "igLoginAvailable" | "verifiedInsights">; notice?: string }) {
  const n = notice ? NOTICES[notice] : null;
  const conn = c.igConnection;
  return (
    <div className="mt-4 space-y-3">
      {n && <p role="status" className={n.tone === "ok" ? "rounded-[12px] bg-ok-bg px-3.5 py-2.5 text-[13px] text-ok" : "rounded-[12px] bg-warn-bg px-3.5 py-2.5 text-[13px] text-warn"}>{n.text}</p>}

      {conn?.status === "active" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line p-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ok-bg text-ok"><BadgeCheck className="h-4.5 w-4.5" /></span>
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold">Connected as @{conn.username}</div>
              <div className="text-[12px] text-mute">{conn.syncedAt ? `Insights read ${ago(conn.syncedAt)}, refreshed daily` : "Reading your insights…"}</div>
            </div>
          </div>
          <div className="flex gap-2">
            <form action={resyncInstagramInsights}><button className="btn-ghost btn-sm"><RefreshCw className="h-3.5 w-3.5" /> Refresh</button></form>
            <form action={disconnectInstagram}><button className="btn-ghost btn-sm text-bad">Disconnect</button></form>
          </div>
        </div>
      ) : conn?.status === "needs_reconnect" ? (
        <div className="flex items-start gap-3 rounded-[14px] bg-warn-bg p-3.5">
          <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-warn" />
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold">Reconnect Instagram</div>
            <p className="mt-0.5 text-[12.5px] text-ink-2">Instagram stopped sharing your insights (the permission was removed or expired). Brands see your last verified numbers until you reconnect.</p>
            <a href="/api/instagram/connect" className="btn-primary btn-sm mt-2.5 inline-flex"><InstagramIcon className="h-4 w-4" /> Reconnect</a>
          </div>
        </div>
      ) : !c.verifiedInsights ? (
        <div className="flex items-start gap-3 rounded-[14px] bg-cobalt-50 p-3.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface text-cobalt"><Lock className="h-4 w-4" /></span>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold">Swap estimates for verified numbers</div>
            <p className="mt-0.5 text-[12.5px] text-ink-2">Connect your Instagram Creator or Business account. We only read your follower stats and never post. Verified creators rank higher in matching.</p>
            {c.igLoginAvailable
              ? <a href="/api/instagram/connect" className="btn-primary btn-sm mt-2.5 inline-flex"><InstagramIcon className="h-4 w-4" /> Connect Instagram</a>
              : <button type="button" disabled className="btn-primary btn-sm mt-2.5">Connect Instagram · soon</button>}
          </div>
        </div>
      ) : null}
    </div>
  );
}
