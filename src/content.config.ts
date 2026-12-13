import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// One post = one folder: src/content/blog/<slug>/index.md, images next to it.
// An optional Polish version sits next to it as index.pl.md and gets the id "pl/<slug>".
const blog = defineCollection({
  loader: glob({
    base: "./src/content/blog",
    pattern: "**/index{,.pl}.{md,mdx}",
    generateId: ({ entry }) => {
      const [folder, file] = entry.split("/");
      return file.startsWith("index.pl.") ? `pl/${folder}` : folder;
    },
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      date: z.coerce.date(),
      updated: z.coerce.date().optional(),
      tags: z.array(z.string()).default([]),
      draft: z.boolean().default(false),
      // Set to "pl" in index.pl.md.
      lang: z.enum(["en", "pl"]).default("en"),
      // Wide photo under the title, e.g. `cover: ./photo.jpg`. Also turns on the photo-story
      // look (numbered sections). `coverAlt` describes it; without it the cover is decorative.
      cover: image().optional(),
      coverAlt: z.string().optional(),
    }),
});

export const collections = { blog };
