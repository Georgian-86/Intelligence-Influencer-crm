"use client";

import { clsx } from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { Check, ListPlus, Plus, Star } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createList, setInList, toggleFavourite } from "@/app/crm/list-actions";
import { toast } from "@/components/crm/toast";

export type ListLite = { id: string; name: string; favourites: boolean; ids: string[] };

/** Star a creator into "My creators". */
export function FavouriteButton({ talentId, on: initial, compact = false, small = false }: { talentId: string; on: boolean; compact?: boolean; small?: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  const flip = () => {
    const next = !on;
    setOn(next);
    start(async () => {
      const res = await toggleFavourite(talentId, next);
      if (!res.ok) { setOn(!next); toast(res.error ?? "Couldn't update My creators", { tone: "error" }); return; }
      toast(next ? "Added to My creators" : "Removed from My creators", next ? { action: { label: "View", href: `/crm/lists/${res.list?.id ?? "fav"}` } } : {});
      router.refresh();
    });
  };
  return (
    <button type="button" onClick={flip} disabled={pending} aria-pressed={on} aria-label={on ? "Remove from My creators" : "Add to My creators"} title={on ? "In My creators" : "Add to My creators"}
      className={clsx(compact ? "grid h-8 w-8 place-items-center rounded-full" : "btn-ghost", small && "btn-sm", "transition-colors", on ? "text-gold" : "text-ink-2", compact && !on && "hover:bg-canvas-2")}>
      <Star className={clsx("h-4 w-4", on && "fill-gold")} />
      {!compact && (on ? "My creator" : "Add to My creators")}
    </button>
  );
}

/**
 * "Add to list" popover: tick lists to add or remove, or make a new one.
 * Works for one creator (profile) or many (bulk bar).
 */
export function AddToList({ talentIds, lists, dark = false, label = "Add to list", align = "right", small = false }: { talentIds: string[]; lists: ListLite[]; dark?: boolean; label?: string; align?: "left" | "right"; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(lists);
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setState(lists), [lists]);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", on);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", on); document.removeEventListener("keydown", key); };
  }, [open]);

  const allIn = (l: ListLite) => talentIds.every((t) => l.ids.includes(t));
  const flip = (l: ListLite) => {
    const remove = allIn(l);
    setState((s) => s.map((x) => (x.id !== l.id ? x : { ...x, ids: remove ? x.ids.filter((i) => !talentIds.includes(i)) : [...new Set([...x.ids, ...talentIds])] })));
    start(async () => {
      const res = await setInList(l.id, talentIds, remove);
      if (!res.ok) { toast(res.error ?? "Couldn't update the list", { tone: "error" }); setState(lists); return; }
      const who = talentIds.length > 1 ? `${talentIds.length} creators ` : "";
      toast(remove ? `Removed ${who}from ${l.name}` : `Added ${who}to ${l.name}`, remove ? {} : { action: { label: "Open list", href: `/crm/lists/${l.id}` } });
      router.refresh();
    });
  };
  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    start(async () => {
      const res = await createList(n, talentIds);
      if (!res.ok || !res.list) { toast(res.error ?? "Couldn't create the list", { tone: "error" }); return; }
      setState((s) => [...s, res.list!]);
      setName("");
      toast(`Created ${n}`, { action: { label: "Open list", href: `/crm/lists/${res.list.id}` } });
      router.refresh();
    });
  };
  const inCount = state.filter(allIn).length;

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog"
        className={dark ? "btn btn-sm border border-white/15 text-white hover:bg-white/10" : clsx("btn-ghost", small && "btn-sm")}>
        <ListPlus className={dark ? "h-3.5 w-3.5" : "h-4 w-4"} /> {label}
        {!dark && inCount > 0 && <span className="rounded-full bg-cobalt-50 px-1.5 text-[11px] font-bold tabular-nums text-cobalt-700">{inCount}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label="Lists" initial={{ opacity: 0, y: dark ? 6 : -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: dark ? 6 : -6, scale: 0.98 }} transition={{ duration: 0.16 }}
            className={clsx("absolute z-50 w-[280px] overflow-hidden rounded-[18px] border border-line bg-surface text-ink shadow-lg", align === "right" ? "right-0" : "left-0", dark ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]")}>
            <div className="border-b border-line px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-mute">{talentIds.length > 1 ? `${talentIds.length} creators` : "Save to"}</div>
            <ul className="max-h-[260px] overflow-auto py-1.5">
              {state.length === 0 && <li className="px-4 py-3 text-[13px] text-mute">No lists yet. Make your first one below.</li>}
              {state.map((l) => {
                const on = allIn(l);
                return (
                  <li key={l.id}>
                    <button type="button" onClick={() => flip(l)} disabled={pending} className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13.5px] hover:bg-canvas">
                      <span className={clsx("grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[6px] border transition-colors", on ? "border-cobalt bg-cobalt text-white" : "border-line-2")}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                      <span className="min-w-0 flex-1 truncate font-medium">{l.favourites && <Star className="mr-1 inline h-3.5 w-3.5 -translate-y-px fill-gold text-gold" />}{l.name}</span>
                      <span className="text-[12px] tabular-nums text-mute">{l.ids.length}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <form onSubmit={create} className="flex gap-2 border-t border-line p-2.5">
              <label className="sr-only" htmlFor="new-list">New list name</label>
              <input id="new-list" value={name} onChange={(e) => setName(e.target.value)} placeholder="New list name" maxLength={80}
                className="h-9 min-w-0 flex-1 rounded-full border border-line bg-canvas/60 px-3.5 text-[13px] outline-none focus:border-cobalt focus:bg-surface" />
              <button disabled={!name.trim() || pending} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-cobalt text-white disabled:bg-line-2" aria-label="Create list"><Plus className="h-4 w-4" /></button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
