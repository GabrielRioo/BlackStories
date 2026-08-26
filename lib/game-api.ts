import type { SupabaseClient } from "@supabase/supabase-js";
import type { NarratorMode } from "./types";

export type Edition = {
  id: string;
  title: string;
  description: string;
  category: string;
  age_rating: number;
  cover_url?: string | null;
  card_front_color: string;
  card_back_color: string;
};
export type RoomState = {
  id: string;
  code: string;
  mode: NarratorMode;
  hostId: string;
  edition: { id: string; title: string; ageRating: number };
  members: Array<{
    id: string;
    name: string;
    avatarUrl: string | null;
    joinedAt: string;
    isHost: boolean;
  }>;
  round: null | {
    id: string;
    status: "playing" | "revealed" | "paused" | "exhausted";
    narratorId: string;
    card: {
      id: string;
      number: number;
      title: string;
      prompt: string;
      solution: string | null;
      frontColor: string;
      backColor: string;
    };
  };
};
export type LibraryCard = {
  id: string;
  card_number: number;
  title: string;
  prompt: string;
  completed: boolean;
  front_color: string;
  back_color: string;
};

export async function listEditions(sb: SupabaseClient) {
  const { data, error } = await sb
    .from("editions")
    .select(
      "id,title,description,category,age_rating,cover_url,card_front_color,card_back_color",
    )
    .eq("status", "published")
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as Edition[];
}
export async function createGameRoom(
  sb: SupabaseClient,
  editionId: string,
  mode: NarratorMode,
) {
  const { data, error } = await sb.rpc("create_game_room", {
    p_edition_id: editionId,
    p_mode: mode,
  });
  if (error) throw error;
  return data as { id: string; code: string };
}
export async function joinGameRoom(sb: SupabaseClient, code: string) {
  const { data, error } = await sb.rpc("join_game_room", { p_code: code });
  if (error) throw error;
  return data as string;
}
export async function getGameRoom(sb: SupabaseClient, id: string) {
  const { data, error } = await sb.rpc("get_game_room", { p_room_id: id });
  if (error) throw error;
  return data as RoomState;
}
export async function listRoomMessages(sb: SupabaseClient, roomId: string) {
  const { data, error } = await sb
    .from("messages")
    .select("id,user_id,body,created_at,profiles(display_name)")
    .eq("room_id", roomId)
    .order("created_at");
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    id: row.id,
    userId: row.user_id,
    name: row.profiles?.display_name ?? "Investigador",
    text: row.body,
    createdAt: new Date(row.created_at).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  }));
}
export async function postRoomMessage(
  sb: SupabaseClient,
  roomId: string,
  userId: string,
  body: string,
) {
  const { error } = await sb
    .from("messages")
    .insert({ room_id: roomId, user_id: userId, body });
  if (error) throw error;
}
export async function listLibraryCards(sb: SupabaseClient, editionId: string) {
  const { data, error } = await sb.rpc("list_library_cards", {
    p_edition_id: editionId,
  });
  if (error) throw error;
  return (data ?? []) as LibraryCard[];
}
export async function revealLibraryCard(sb: SupabaseClient, cardId: string) {
  const { data, error } = await sb.rpc("reveal_library_card", {
    p_card_id: cardId,
  });
  if (error) throw error;
  return data as string;
}
export async function listEditorCards(sb: SupabaseClient, editionId: string) {
  const { data, error } = await sb.rpc("list_editor_cards", {
    p_edition_id: editionId,
  });
  if (error) throw error;
  return data ?? [];
}
