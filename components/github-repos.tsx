import { Star } from 'lucide-react';
import { getRecentRepos, githubUsername } from '@/lib/github';

const monthYear = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export async function GithubRepos({ profileUrl }: { profileUrl: string }) {
  const username = githubUsername(profileUrl);
  if (!username) return null;

  const result = await getRecentRepos(username);
  if (result.ok && result.repos.length === 0) return null;

  return (
    <section
      aria-labelledby="recent-repos"
      className="reveal accent-rule mt-20 grid gap-6 border-t pt-8 lg:grid-cols-[20rem_1fr] lg:gap-16"
    >
      <div className="lg:sticky lg:top-20 lg:self-start">
        <h2 id="recent-repos" className="text-xl font-semibold">
          Recent on GitHub
        </h2>
        <p className="mt-1 text-sm text-fd-muted-foreground">Public repositories, latest push first.</p>
        <a href={profileUrl} className="mt-1 inline-flex min-h-11 items-center text-sm underline underline-offset-4">
          github.com/{username}
        </a>
      </div>

      {result.ok ? (
        <ul className="border-t">
          {result.repos.map((repo) => (
            <li key={repo.url} className="group relative grid gap-1 border-b py-3 sm:grid-cols-[1fr_auto] sm:gap-6">
              <div className="min-w-0">
                <a
                  href={repo.url}
                  className="draw-underline font-mono text-sm font-medium break-words after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-fd-foreground"
                >
                  {repo.name}
                </a>
                {repo.description && <p className="mt-1 text-sm text-fd-muted-foreground">{repo.description}</p>}
              </div>
              <p className="flex flex-wrap items-baseline gap-x-3 font-mono text-xs text-fd-muted-foreground sm:justify-end">
                {repo.language && <span>{repo.language}</span>}
                {repo.stars > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Star aria-hidden className="size-3" />
                    <span className="sr-only">Stars:</span>
                    {repo.stars}
                  </span>
                )}
                <span>
                  pushed <time dateTime={repo.pushedAt}>{monthYear.format(new Date(repo.pushedAt))}</time>
                </span>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fd-muted-foreground">
          GitHub did not answer when this page was built. The repositories are still on the profile linked here.
        </p>
      )}
    </section>
  );
}
