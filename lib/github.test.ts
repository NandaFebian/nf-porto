import { describe, expect, it } from 'vitest';
import { githubUsername, toRecentRepos } from './github';

const repo = (overrides: Record<string, unknown>) => ({
  name: 'repo',
  html_url: 'https://github.com/NandaFebian/repo',
  description: null,
  language: 'TypeScript',
  stargazers_count: 0,
  pushed_at: '2026-01-01T00:00:00Z',
  fork: false,
  archived: false,
  ...overrides,
});

describe('githubUsername', () => {
  it('reads the account from a profile URL', () => {
    expect(githubUsername('https://github.com/NandaFebian')).toBe('NandaFebian');
    expect(githubUsername('https://github.com/NandaFebian/')).toBe('NandaFebian');
  });

  it('rejects other hosts and malformed values', () => {
    expect(githubUsername('https://gitlab.com/NandaFebian')).toBeUndefined();
    expect(githubUsername('https://github.com/')).toBeUndefined();
    expect(githubUsername('not a url')).toBeUndefined();
  });
});

describe('toRecentRepos', () => {
  it('drops forks, archived repos, and the profile README repo, sorts by latest push, and limits', () => {
    const repos = toRecentRepos(
      [
        repo({ name: 'old', pushed_at: '2025-01-01T00:00:00Z' }),
        repo({ name: 'fork', fork: true, pushed_at: '2026-06-01T00:00:00Z' }),
        repo({ name: 'archived', archived: true, pushed_at: '2026-06-01T00:00:00Z' }),
        repo({ name: 'nandafebian', pushed_at: '2026-07-01T00:00:00Z' }),
        repo({ name: 'new', pushed_at: '2026-05-01T00:00:00Z' }),
        repo({ name: 'mid', pushed_at: '2026-02-01T00:00:00Z' }),
      ],
      'NandaFebian',
      2,
    );
    expect(repos.map((r) => r.name)).toEqual(['new', 'mid']);
  });

  it('throws on a response that is not a repo list', () => {
    expect(() => toRecentRepos({ message: 'API rate limit exceeded' }, 'NandaFebian', 6)).toThrow();
  });
});
