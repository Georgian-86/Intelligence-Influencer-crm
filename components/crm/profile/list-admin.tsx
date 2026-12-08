"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { createList, deleteList, renameList, setInList } from "@/app/crm/list-actions";
import { toast } from "@/components/crm/toast";

/** "New list" button with an inline name field. */
export function NewListButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!open) return <button onClick={() => setOpen(true)} className="btn-primary"><Plus className="h-4 w-4" /> New list</button>;
  return (
    <form className="flex gap-2" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const res = await createList(name);
        if (!res.ok || !res.list) return void toast(res.error ?? "Couldn't create the list", { tone: "error" });
        toast(`Created ${res.list.name}`);
        router.push(`/crm/lists/${res.list.id}`);
      });
    }}>
      <label className="sr-only" htmlFor="nl">List name</label>
      <input id="nl" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Diwali gifting · Pune" className="input h-11 w-64 rounded-full text-[14px]" />
      <button disabled={!name.trim() || pending} className="btn-primary">{pending ? "Creating…" : "Create"}</button>
      <button type="button" onClick={() => setOpen(false)} className="btn-ghost" aria-label="Cancel"><X className="h-4 w-4" /></button>
    </form>
  );
}

/** Rename and delete controls on a list page. */
export function ListAdmin({ id, name, favourites }: { id: string; name: string; favourites: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (editing) {
    return (
      <form className="flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await renameList(id, value);
          if (!res.ok) return void toast(res.error ?? "Couldn't rename", { tone: "error" });
          setEditing(false);
          router.refresh();
        });
      }}>
        <label className="sr-only" htmlFor="rn">List name</label>
        <input id="rn" autoFocus value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} className="input h-10 w-60 rounded-full text-[14px]" />
        <button disabled={pending} className="btn-primary btn-sm">Save</button>
        <button type="button" onClick={() => setEditing(false)} className="btn-ghost btn-sm">Cancel</button>
      </form>
    );
  }
  return (
    <>
      <button onClick={() => setEditing(true)} className="btn-ghost btn-sm"><Pencil className="h-3.5 w-3.5" /> Rename</button>
      {!favourites && (
        <button disabled={pending} onClick={() => {
          if (!confirm(`Delete “${name}”? The creators stay in Talent.`)) return;
          start(async () => {
            const res = await deleteList(id);
            if (!res.ok) return void toast(res.error ?? "Couldn't delete", { tone: "error" });
            toast(`Deleted ${name}`);
            router.push("/crm/lists");
          });
        }} className="btn-ghost btn-sm text-bad"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
      )}
    </>
  );
}

export function RemoveFromList({ listId, talentId, name }: { listId: string; talentId: string; name: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button disabled={pending} aria-label={`Remove ${name} from list`} title="Remove from list"
      onClick={() => start(async () => {
        const res = await setInList(listId, [talentId], true);
        if (!res.ok) return void toast(res.error ?? "Couldn't remove", { tone: "error" });
        toast(`Removed ${name}`);
        router.refresh();
      })}
      className="grid h-8 w-8 place-items-center rounded-full text-faint transition-colors hover:bg-bad-bg hover:text-bad disabled:opacity-40">
      <X className="h-4 w-4" />
    </button>
  );
}
