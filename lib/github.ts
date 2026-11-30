import { z } from 'zod';

export const reposRevalidateSeconds = 3600;

const repoSchema = z.object({
  name: z.string(),
  html_url: z.url(),
  description: z.string().nullable(),
  language: z.string().nullable(),
  stargazers_count: z.number(),
  pushed_at: z.string(),
  fork: z.boolean(),
  archived: z.boolean(),
});

export interface Repo {
  name: string;
  url: string;
  description: string | null;
  language: string | null;
  stars: number;
  pushedAt: string;
}

export type RepoResult = { ok: true; repos: Repo[] } | { ok: false };

/** Reads the account name from a profile URL such as https://github.com/NandaFebian. */
export function githubUsername(profileUrl: string): string | undefined {
  if (!URL.canParse(profileUrl)) return undefined;
  const url = new URL(profileUrl);
  if (url.hostname !== 'github.com') return undefined;
  const [name] = url.pathname.split('/').filter(Boolean);
  return name && /^[a-z\d-]+$/i.test(name) ? name : undefined;
}

/**
 * Forks, archived repos, and the profile README repo (named after the account) are not the
 * owner's current work, so they are left out.
 */
export function toRecentRepos(data: unknown, username: string, limit: number): Repo[] {
  return z
    .array(repoSchema)
    .parse(data)
    .filter((repo) => !repo.fork && !repo.archived && repo.name.toLowerCase() !== username.toLowerCase())
    .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at))
    .slice(0, limit)
    .map((repo) => ({
      name: repo.name,
      url: repo.html_url,
      description: repo.description,
      language: repo.language,
      stars: repo.stargazers_count,
      pushedAt: repo.pushed_at,
    }));
}

export async function getRecentRepos(username: string, limit = 6): Promise<RepoResult> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  // Without a token GitHub allows 60 requests an hour per IP, which a shared build host can use up.
  const token = process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const response = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?type=owner&sort=pushed&per_page=30`,
      { headers, next: { revalidate: reposRevalidateSeconds } },
    );
    if (!response.ok) {
      console.error(`GitHub repos request failed: ${response.status} ${response.statusText}`);
      return { ok: false };
    }
    return { ok: true, repos: toRecentRepos(await response.json(), username, limit) };
  } catch (error) {
    console.error('GitHub repos request failed', error);
    return { ok: false };
  }
}
