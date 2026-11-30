import { z } from "zod";
import type { Fragrance } from "./types";

export const USERNAME = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set(["admin", "administrator", "moderator", "mod", "owner", "flacon", "official", "support", "help", "staff", "system", "google", "salon", "collections", "events", "privacy", "rules", "deleted", "anonymous"]);
export const usernameProblem = (u: string) =>
  !USERNAME.test(u) ? "Use 3 to 20 small letters, numbers or underscores." : RESERVED.has(u.replace(/_/g, "")) ? "That name is reserved. Choose another." : null;

/** Plain text only. Invisible and direction-changing characters are dropped: they are used to disguise text. */
export const cleanText = (s: string) =>
  s.normalize("NFC").replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f​‎‏‪-‮⁠-⁩﻿]/g, "").replace(/\p{M}{5,}/gu, "").replace(/\n{3,}/g, "\n\n").trim();

/** Sessions are seen by strangers, so contact details and links are refused rather than trusted to good sense. */
export const hasContact = (s: string) => /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|me|io|gg|co|ly|app|link)\b|[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(s) || (s.match(/\+?\d[\d\s().-]{6,}\d/g) ?? []).some((m) => { const n = m.replace(/\D/g, "").length; return n >= 8 && n <= 15; });

/** A display name is free to repeat, so it must not pass for the site, a contact detail or somebody's handle. */
export const cleanName = (s: string) => cleanText(s).replace(/\s+/g, " ");
export function nameProblem(raw: string): string | null {
  const n = cleanName(raw);
  if (!/[\p{L}\p{N}]/u.test(n)) return "Write a name people can read.";
  if (n.length > 30) return "Keep the name to 30 characters.";
  if (n.includes("@") || hasContact(n)) return "Leave emails, phone numbers, links and @ out of your name.";
  const bare = n.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (RESERVED.has(bare) || /flacon|moderator|administrator/.test(bare)) return "That name could be mistaken for the site. Choose another.";
  return null;
}
/** A starting point for the handle. The person can change it before saving. */
export function suggestHandle(name: string, n: number): string {
  const base = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 14);
  return `${base || "scent"}_${String(1000 + (n % 9000))}`;
}

const username = z.string().min(1).max(20), itemId = z.string().min(1).max(200), id = z.string().min(1).max(60);
export const Action = z.discriminatedUnion("do", [
  z.object({ do: z.literal("me") }),
  z.object({ do: z.literal("setup"), username, display: z.string().max(200), adult: z.literal(true), rules: z.literal(true) }),
  z.object({ do: z.literal("settings"), display: z.string().max(200).optional(), sharing: z.boolean().optional(), showWishlist: z.boolean().optional(), showRatings: z.boolean().optional() }),
  z.object({ do: z.literal("hide"), itemId, on: z.boolean() }),
  z.object({ do: z.literal("browse"), q: z.string().max(40), page: z.number().int().min(0).max(200) }),
  z.object({ do: z.literal("view"), username }),
  z.object({ do: z.literal("thread"), username, itemId }),
  z.object({ do: z.literal("like"), username, itemId, on: z.boolean() }),
  z.object({ do: z.literal("comment"), username, itemId, body: z.string().max(2000) }),
  z.object({ do: z.literal("uncomment"), id }),
  z.object({ do: z.literal("report"), commentId: id.optional(), sessionId: id.optional(), username: username.optional(), reason: z.string().max(1000) }),
  z.object({ do: z.literal("block"), username, on: z.boolean() }),
  z.object({ do: z.literal("adult"), adult: z.literal(true) }),
  z.object({ do: z.literal("sessions"), mode: z.enum(["upcoming", "mine"]), q: z.string().max(40), page: z.number().int().min(0).max(200) }),
  z.object({ do: z.literal("session"), id }),
  z.object({ do: z.literal("host"), id: id.optional(), title: z.string().max(300), place: z.string().max(300), area: z.string().max(300), details: z.string().max(2000), starts: z.number().int(), hours: z.number().min(0.5).max(12), zone: z.string().max(60), capacity: z.number().int().min(1).max(200).nullable(), publicPlace: z.literal(true) }),
  z.object({ do: z.literal("cancel"), id }),
  z.object({ do: z.literal("rsvp"), id, on: z.boolean() }),
  z.object({ do: z.literal("activity") }),
  z.object({ do: z.literal("reports") }),
  z.object({ do: z.literal("resolve"), reportId: id, verdict: z.enum(["dismiss", "remove", "suspend"]) }),
  z.object({ do: z.literal("unsuspend"), username }),
]);
export type Action = z.infer<typeof Action>;

export type Who = { username: string; display: string };
export type MyProfile = Who & { sharing: boolean; showWishlist: boolean; showRatings: boolean; suspended: boolean; adult: boolean };
export type Me = { profile: MyProfile | null; unread: number; hidden: string[]; blocked: Who[]; admin: boolean };
export type SharedItem = Fragrance & { moods: Fragrance["hint"]; shelf: "cabinet" | "coveted"; rating: number; likes: number; comments: number; liked: boolean };
export type Shared = Who & { mine: boolean; sharing: boolean; items: SharedItem[] };
export type Comment = Who & { id: string; linked: boolean; mine: boolean; canRemove: boolean; body: string; at: number };
export type Thread = { likes: number; liked: boolean; comments: Comment[] };
export type Member = Who & { count: number; covers: { name: string; house: string; notes: Fragrance["notes"]; photo: Fragrance["photo"] }[] };
export type Event = Who & { kind: "like" | "comment" | "going" | "changed" | "cancelled"; linked: boolean; item: string; body: string | null; at: number; fresh: boolean };
export type Session = { id: string; host: Who; linked: boolean; mine: boolean; title: string; place: string; area: string; details: string; starts: number; ends: number; zone: string; capacity: number | null; count: number; full: boolean; going: boolean; names: Who[]; cancelled: boolean; changed: boolean };
export type Report = Who & { id: string; what: "person" | "comment" | "session"; suspended: boolean; body: string | null; reason: string; at: number };
