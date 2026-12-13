import { getCollection, type CollectionEntry } from "astro:content";

export type Post = CollectionEntry<"blog">;
export type Lang = "en" | "pl";

const visible = ({ data }: Post) => import.meta.env.DEV || !data.draft;
const byDate = (a: Post, b: Post) => b.data.date.valueOf() - a.data.date.valueOf();

// The main (English) posts: the list, tags, RSS and posts.json.
// Drafts show up in `npm run dev`, never in a build.
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection("blog", (p) => visible(p) && p.data.lang === "en");
  return posts.sort(byDate);
}

// Every post in every language, for the post pages themselves.
export async function getAllPosts(): Promise<Post[]> {
  const posts = await getCollection("blog", visible);
  return posts.sort(byDate);
}

// The folder name, shared by all language versions of a post.
export const baseSlug = (post: Post) => post.id.replace(/^pl\//, "");

export const postUrl = (post: Post) => `/${post.id}/`;

// The other language versions of a post, e.g. the PL one for an EN post.
export function translations(post: Post, all: Post[]): Post[] {
  return all.filter((p) => p.id !== post.id && baseSlug(p) === baseSlug(post));
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export function readingTime(body = ""): number {
  return Math.max(1, Math.round(body.split(/\s+/).length / 220));
}

export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function getTags(posts: Post[]): Map<string, { name: string; posts: Post[] }> {
  const tags = new Map<string, { name: string; posts: Post[] }>();
  for (const post of posts) {
    for (const name of post.data.tags) {
      const slug = slugify(name);
      if (!tags.has(slug)) tags.set(slug, { name, posts: [] });
      tags.get(slug)!.posts.push(post);
    }
  }
  return tags;
}
