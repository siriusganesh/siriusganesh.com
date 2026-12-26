import { execFileSync } from 'node:child_process';

// Build identifier for the page footer: v<commit date>-<short sha>, for example
// v2026.12.25-526e2a7. Both parts come from the commit being built, so the
// string changes with every commit to main. There is no counter file and no
// bump commit. A commit count is not used because Cloudflare Pages can build
// from a shallow clone, which would give a wrong count.

function git(args: string[]): string | null {
  try {
    const out = execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return out || null;
  } catch {
    return null;
  }
}

export function buildVersion(): string {
  // Cloudflare Pages sets CF_PAGES_COMMIT_SHA. Locally, ask git.
  const sha = (process.env.CF_PAGES_COMMIT_SHA ?? git(['rev-parse', 'HEAD']))?.slice(0, 7);
  if (!sha) return 'dev';
  const date = git(['log', '-1', '--format=%cs'])?.replaceAll('-', '.');
  return date ? `v${date}-${sha}` : `v${sha}`;
}
