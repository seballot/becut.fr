import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const actSchema = z.object({
  year: z.number(),
  id: z.string(),
  title: z.string(),
  date: z.string().optional(),
  time: z.string().optional(),
  imageCard: z.string(),
  imageFull: z.string().optional(),
  description: z.string().optional(),
  website: z.string().optional(),
  youtube: z.string().optional(),
});

const acts = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./src/content/acts" }),
  schema: actSchema,
});

const balSchema = z.object({
  year: z.number(),
  title: z.string(),
  affiche3d: z.boolean().optional(),
  posterImage: z.string(),
  hornsImage: z.string().optional(),
  ticketLabel: z.string().optional(),
  ticketUrl: z.string().optional(),
  partnersImage: z.string().optional(),
});

const bal = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/bal-imprononcable" }),
  schema: balSchema,
});

const rdvSchema = z.object({
  number: z.number(),
  title: z.string(),
  date: z.string(),
  place: z.string(),
  image: z.string(),
});

const rdv = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./src/content/rdv-becut" }),
  schema: rdvSchema,
});

export const collections = { acts, bal, rdv };