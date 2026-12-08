import "server-only";
/**
 * Creator lists. Live: talent_lists + talent_list_items (migration 0008).
 * Demo: kept in a cookie so adding to a list survives navigation while clicking around.
 */
import { cookies } from "next/headers";
import { isDemo } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";

export type TalentList = { id: string; name: string; favourites: boolean; ids: string[]; createdAt: string };

export const DEMO_LISTS_COOKIE = "vigor_demo_lists";

const DEMO_SEED: TalentList[] = [
  { id: "fav", name: "My creators", favourites: true, ids: ["c003", "c007", "c012", "c018"], createdAt: "2026-10-02T09:00:00.000Z" },
  { id: "l-food", name: "Campus food shortlist", favourites: false, ids: ["c002", "c005", "c009", "c014", "c021"], createdAt: "2026-11-04T09:00:00.000Z" },
  { id: "l-diwali", name: "Diwali gifting · Mumbai", favourites: false, ids: ["c001", "c004", "c010"], createdAt: "2026-10-21T09:00:00.000Z" },
];

export async function readDemoLists(): Promise<TalentList[]> {
  const raw = (await cookies()).get(DEMO_LISTS_COOKIE)?.value;
  if (!raw) return DEMO_SEED;
  try {
    const v = JSON.parse(raw) as TalentList[];
    return Array.isArray(v) ? v : DEMO_SEED;
  } catch {
    return DEMO_SEED;
  }
}

export async function getLists(orgId: string): Promise<TalentList[]> {
  if (isDemo()) return readDemoLists();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("talent_lists")
    .select("id, name, is_favourites, created_at, talent_list_items(talent_id)")
    .eq("org_id", orgId)
    .order("is_favourites", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) return []; // migration 0008 not applied yet: lists simply don't show
  return (data ?? []).map((l) => ({
    id: l.id, name: l.name, favourites: l.is_favourites, createdAt: l.created_at,
    ids: ((l.talent_list_items ?? []) as { talent_id: string }[]).map((i) => i.talent_id),
  }));
}

export async function getList(orgId: string, id: string) {
  return (await getLists(orgId)).find((l) => l.id === id) ?? null;
}
