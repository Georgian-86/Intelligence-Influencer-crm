"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getUser, requireAgency } from "@/lib/session";
import { isDemo } from "@/lib/demo";
import { DEMO_LISTS_COOKIE, getLists, readDemoLists, type TalentList } from "./_lib/lists";

type Result = { ok: boolean; error?: string; list?: TalentList };

async function writeDemo(lists: TalentList[]) {
  (await cookies()).set(DEMO_LISTS_COOKIE, JSON.stringify(lists), { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
}

function touch() {
  revalidatePath("/crm/lists", "layout");
  revalidatePath("/crm/talent", "layout");
}

/** Create a list, optionally seeded with creators. */
export async function createList(name: string, talentIds: string[] = []): Promise<Result> {
  const agency = await requireAgency();
  const clean = name.trim().slice(0, 80);
  if (!clean) return { ok: false, error: "Give the list a name" };
  if (isDemo()) {
    const lists = await readDemoLists();
    const list: TalentList = { id: `l-${Date.now().toString(36)}`, name: clean, favourites: false, ids: [...new Set(talentIds)], createdAt: new Date().toISOString() };
    await writeDemo([...lists, list]);
    touch();
    return { ok: true, list };
  }
  const user = await getUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("talent_lists").insert({ org_id: agency.orgId, name: clean, created_by: user?.id }).select("id, name, created_at").single();
  if (error || !data) return { ok: false, error: error?.message ?? "Couldn't create the list" };
  if (talentIds.length) {
    const { error: e2 } = await supabase.from("talent_list_items").insert(talentIds.map((t) => ({ list_id: data.id, talent_id: t, added_by: user?.id })));
    if (e2) return { ok: false, error: e2.message };
  }
  touch();
  return { ok: true, list: { id: data.id, name: data.name, favourites: false, ids: talentIds, createdAt: data.created_at } };
}

/** Add creators to a list, or take them out when `remove` is set. */
export async function setInList(listId: string, talentIds: string[], remove = false): Promise<Result> {
  const agency = await requireAgency();
  if (!talentIds.length) return { ok: false, error: "Pick at least one creator" };
  if (isDemo()) {
    const lists = await readDemoLists();
    const next = lists.map((l) => l.id !== listId ? l : { ...l, ids: remove ? l.ids.filter((i) => !talentIds.includes(i)) : [...new Set([...l.ids, ...talentIds])] });
    await writeDemo(next);
    touch();
    return { ok: true, list: next.find((l) => l.id === listId) };
  }
  const supabase = await createClient();
  const user = await getUser();
  const { error } = remove
    ? await supabase.from("talent_list_items").delete().eq("list_id", listId).in("talent_id", talentIds)
    : await supabase.from("talent_list_items").upsert(talentIds.map((t) => ({ list_id: listId, talent_id: t, added_by: user?.id })), { onConflict: "list_id,talent_id", ignoreDuplicates: true });
  if (error) return { ok: false, error: error.message };
  touch();
  return { ok: true, list: (await getLists(agency.orgId)).find((l) => l.id === listId) };
}

/** Star / unstar a creator in the org's "My creators" list, creating it the first time. */
export async function toggleFavourite(talentId: string, on: boolean): Promise<Result> {
  const agency = await requireAgency();
  const lists = await getLists(agency.orgId);
  let fav = lists.find((l) => l.favourites);
  if (!fav) {
    if (!on) return { ok: true };
    if (isDemo()) {
      fav = { id: "fav", name: "My creators", favourites: true, ids: [], createdAt: new Date().toISOString() };
      await writeDemo([fav, ...lists]);
    } else {
      const user = await getUser();
      const supabase = await createClient();
      const { data, error } = await supabase.from("talent_lists").insert({ org_id: agency.orgId, name: "My creators", is_favourites: true, created_by: user?.id }).select("id").single();
      if (error || !data) return { ok: false, error: error?.message ?? "Couldn't create My creators" };
      fav = { id: data.id, name: "My creators", favourites: true, ids: [], createdAt: new Date().toISOString() };
    }
  }
  return setInList(fav.id, [talentId], !on);
}

export async function renameList(listId: string, name: string): Promise<Result> {
  await requireAgency();
  const clean = name.trim().slice(0, 80);
  if (!clean) return { ok: false, error: "Give the list a name" };
  if (isDemo()) {
    await writeDemo((await readDemoLists()).map((l) => (l.id === listId ? { ...l, name: clean } : l)));
    touch();
    return { ok: true };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("talent_lists").update({ name: clean, updated_at: new Date().toISOString() }).eq("id", listId);
  touch();
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function deleteList(listId: string): Promise<Result> {
  await requireAgency();
  if (isDemo()) {
    await writeDemo((await readDemoLists()).filter((l) => l.id !== listId));
    touch();
    return { ok: true };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("talent_lists").delete().eq("id", listId);
  touch();
  return error ? { ok: false, error: error.message } : { ok: true };
}
