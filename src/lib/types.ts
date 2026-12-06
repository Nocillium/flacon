import { z } from "zod";
import { ACCORDS, MOODS } from "./scent";

const keys = <T extends object>(o: T) => Object.keys(o) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]];
const note = z.string().max(60);
export const NotesSchema = z.object({ top: z.array(note).max(30), heart: z.array(note).max(30), base: z.array(note).max(30) });
export type Notes = z.infer<typeof NotesSchema>;

export const CONCENTRATIONS = ["Cologne", "EDT", "EDP", "Parfum"] as const;
export type Concentration = (typeof CONCENTRATIONS)[number];
export const AudienceSchema = z.enum(["m", "f", "u"]);
export type Audience = z.infer<typeof AudienceSchema>;

const httpsUrl = z.string().max(600).regex(/^https:\/\//);
export const PhotoSchema = z.object({
  src: z.union([httpsUrl, z.string().max(160_000).regex(/^data:image\/(webp|jpeg|png);base64,/)]),
  credit: z.string().max(80).optional(),
  href: httpsUrl.optional(),
});
export type Photo = z.infer<typeof PhotoSchema>;

export const MoodsSchema = z.array(z.enum(keys(MOODS))).max(9);

/** A fragrance as known to the catalog or an outside source. */
export const FragranceSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(120),
  house: z.string().max(120),
  audience: AudienceSchema.nullable(),
  year: z.number().int().nullable(),
  concentration: z.enum(CONCENTRATIONS).nullable(),
  notes: NotesSchema,
  hint: MoodsSchema.nullable(), // moods from a source that knows better than the notes alone
  photo: PhotoSchema.nullable(),
  dupeOf: z.string().max(120).optional(), // what its owner says it copies; empty = not a dupe; absent = ask the reference
  source: z.object({ label: z.string().max(40), url: httpsUrl }).nullable(),
});
export type Fragrance = z.infer<typeof FragranceSchema>;

/** A fragrance on one of the user's shelves. Removed items stay as tombstones so sync can see the removal. */
export const ItemSchema = FragranceSchema.extend({
  shelf: z.enum(["cabinet", "coveted"]),
  moods: MoodsSchema.nullable(), // the user's own filing; null = automatic
  rating: z.number().int().min(0).max(5),
  addedAt: z.number(),
  updatedAt: z.number(),
  removed: z.boolean(),
  noPhoto: z.boolean().optional(), // they took the photo off on purpose, so do not look for one again
});
export type Item = z.infer<typeof ItemSchema>;

export const ProfileSchema = z.object({
  audience: AudienceSchema,
  loves: z.array(z.enum(keys(ACCORDS))).max(15),
  updatedAt: z.number(),
});
export type Profile = z.infer<typeof ProfileSchema>;

/** One day in the wear calendar. Name and house are kept so the day still reads after the bottle is gone. Cleared days stay as tombstones for sync. */
export const WornSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ref: z.string().max(200), // the item's id; empty once cleared
  name: z.string().max(120),
  house: z.string().max(120),
  note: z.string().max(200).optional(),
  updatedAt: z.number(),
});
export type Worn = z.infer<typeof WornSchema>;

export const CabinetSchema = z.object({ profile: ProfileSchema.nullable(), items: z.array(ItemSchema).max(2000), worn: z.array(WornSchema).max(4000).default([]) });
export type Cabinet = z.infer<typeof CabinetSchema>;
export const EMPTY: Cabinet = { profile: null, items: [], worn: [] };
