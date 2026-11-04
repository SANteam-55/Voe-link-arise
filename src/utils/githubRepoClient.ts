import type { RepoStatusPayload, RepoFileItem } from '../types/repo';
import {
  parseLinksTxt,
  parseLastRunLog,
  extractBulkVoeUrls,
  serializeLinksTxt,
  TARGET_PLAYBACK_SECONDS,
  MIN_REQUIRED_TS_SEGMENTS,
} from './voeRules';

export const DEFAULT_GITHUB_REPO = 'SANteam-55/Voe-link-arise';
export const DEFAULT_GITHUB_BRANCH = 'main';
export const GITHUB_PAGES_PANEL_URL = 'https://santeam-55.github.io/Voe-link-arise/';

const STORAGE_KEY_TOKEN = 'voe_keeper_gh_token';
const STORAGE_KEY_REPO = 'voe_keeper_gh_repo';
const STORAGE_KEY_LINKS_CACHE = 'voe_keeper_gh_links_cache';

export function getSavedGitHubToken(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_TOKEN) || '';
  } catch {
    return '';
  }
}

export function setSavedGitHubToken(token: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_TOKEN, token.trim());
  } catch {}
}

export function getSavedGitHubRepo(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_REPO);
    if (saved && saved.includes('/')) return saved;
  } catch {}

  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
    const owner = window.location.hostname.replace('.github.io', '');
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    if (owner && pathParts.length > 0) {
      return `${owner}/${pathParts[0]}`;
    }
  }
  return DEFAULT_GITHUB_REPO;
}

const REPO_FILE_SPECS: Array<Omit<RepoFileItem, 'exists' | 'content' | 'lineCount' | 'byteSize'>> = [
  {
    id: 'links',
    path: 'links.txt',
    title: 'links.txt',
    role: 'Video Links Input (1 voe.sx URL per line, # comments supported)',
    specSection: 'Section 4.1 & 5.1',
  },
  {
    id: 'requirements',
    path: 'requirements.txt',
    title: 'requirements.txt',
    role: 'Python Dependencies (Playwright & Stealth Helpers)',
    specSection: 'Section 4.2',
  },
  {
    id: 'bot',
    path: 'voe_bot.py',
    title: 'voe_bot.py',
    role: 'Main Python Automation Bot (Redirect Handler, Xvfb Stealth, 50s Native Player Loop & Decoy Trap Detector)',
    specSection: 'Section 4.3 & 5',
  },
  {
    id: 'workflow',
    path: '.github/workflows/voe_keepalive.yml',
    title: '.github/workflows/voe_keepalive.yml',
    role: 'GitHub Actions 15-Day Cron (0 6 1,16 * *) + Manual Trigger + Auto-Commit Keepalive',
    specSection: 'Section 4.4 & 6',
  },
  {
    id: 'readme',
    path: 'README.md',
    title: 'README.md',
    role: 'Hindi / Hinglish Operations Guide (Links, Decoy Alerts & PROXY_URL Secret)',
    specSection: 'Section 4.5',
  },
  {
    id: 'log',
    path: 'last_run.log',
    title: 'last_run.log',
    role: 'Per-Run Verification Audit Log (Created/Updated After Real 50s Chromium Execution)',
    specSection: 'Section 1 & 5.8',
  },
];

async function fetchRawFileFromGitHub(
  repo: string,
  filePath: string,
  token?: string
): Promise<{ exists: boolean; content: string }> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.v3.raw',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // 1. Try GitHub API first (always fresh, bypasses CDN cache)
  try {
    const apiRes = await fetch(
      `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${DEFAULT_GITHUB_BRANCH}&t=${Date.now()}`,
      { headers }
    );
    if (apiRes.ok) {
      const text = await apiRes.text();
      return { exists: true, content: text };
    }
  } catch {}

  // 2. Fallback to raw.githubusercontent.com
  try {
    const rawRes = await fetch(
      `https://raw.githubusercontent.com/${repo}/${DEFAULT_GITHUB_BRANCH}/${filePath}?t=${Date.now()}`
    );
    if (rawRes.ok) {
      const text = await rawRes.text();
      return { exists: true, content: text };
    }
  } catch {}

  // 3. Fallback to relative static copy in GitHub Pages dist/
  try {
    const localRes = await fetch(`./${filePath}?t=${Date.now()}`);
    if (localRes.ok) {
      const text = await localRes.text();
      if (!text.trim().toLowerCase().startsWith('<!doctype html')) {
        return { exists: true, content: text };
      }
    }
  } catch {}

  return { exists: false, content: '' };
}

/**
 * Loads the complete repository state directly from GitHub (`SANteam-55/Voe-link-arise`)
 * when running as a static GitHub Pages panel (`https://santeam-55.github.io/Voe-link-arise/`).
 */
export async function fetchGitHubRepoState(): Promise<RepoStatusPayload> {
  const repo = getSavedGitHubRepo();
  const token = getSavedGitHubToken();

  const files: RepoFileItem[] = await Promise.all(
    REPO_FILE_SPECS.map(async (spec) => {
      const { exists, content } = await fetchRawFileFromGitHub(repo, spec.path, token);
      let finalContent = content;

      if (spec.id === 'links') {
        try {
          const cachedLinks = localStorage.getItem(STORAGE_KEY_LINKS_CACHE);
          if (!exists && cachedLinks) {
            finalContent = cachedLinks;
          }
        } catch {}
      }

      const lineCount = finalContent ? finalContent.split(/\r?\n/).length : 0;
      const byteSize = new Blob([finalContent]).size;
      return {
        ...spec,
        exists: exists || Boolean(finalContent),
        content: finalContent,
        lineCount,
        byteSize,
      };
    })
  );

  const linksFile = files.find((f) => f.id === 'links');
  const logFile = files.find((f) => f.id === 'log');

  return {
    files,
    parsedLinks: parseLinksTxt(linksFile?.content || ''),
    parsedLog: parseLastRunLog(logFile?.content || ''),
    liveRun: {
      isRunning: false,
      runId: null,
      startedAt: null,
      finishedAt: null,
      phase: 'IDLE',
      currentLinkIndex: 0,
      totalLinks: 0,
      currentUrl: null,
      resolvedDomain: null,
      pageTitle: null,
      playerState: 'idle',
      progressBarText: '00:00',
      bufferedEndSeconds: 0,
      bufferingSeconds: 0,
      playListenerFired: false,
      elapsedSeconds: 0,
      targetSeconds: TARGET_PLAYBACK_SECONDS,
      videoCurrentTime: 0,
      realSegmentsLoaded: 0,
      m3u8Count: 0,
      tsCount: 0,
      targetTsSegments: MIN_REQUIRED_TS_SEGMENTS,
      voePingsCount: 0,
      decoyDetected: false,
      decoyMatchedKeyword: null,
      liveScreenshotDataUrl: null,
      events: [],
    },
  };
}

/**
 * Commits updated `links.txt` directly to `https://github.com/SANteam-55/Voe-link-arise`
 * using the GitHub Contents REST API if a token is configured, or caches locally.
 */
export async function commitLinksTxtToGitHub(
  newLinksContent: string,
  commitMessage: string = 'chore: update links.txt via VOE-Keeper Web Panel'
): Promise<{ ok: boolean; committedToGitHub: boolean; error?: string }> {
  try {
    localStorage.setItem(STORAGE_KEY_LINKS_CACHE, newLinksContent);
  } catch {}

  const repo = getSavedGitHubRepo();
  const token = getSavedGitHubToken();

  if (!token) {
    return {
      ok: true,
      committedToGitHub: false,
    };
  }

  try {
    // 1. Get current file SHA from GitHub
    const getRes = await fetch(
      `https://api.github.com/repos/${repo}/contents/links.txt?ref=${DEFAULT_GITHUB_BRANCH}`,
      {
        headers: {
          Accept: 'application/vnd.github.v3+json',
          Authorization: `Bearer ${token}`,
        },
      }
    );

    let sha: string | undefined;
    if (getRes.ok) {
      const getJson = await getRes.json();
      sha = getJson.sha;
    }

    // 2. Encode UTF-8 string to base64
    const base64Content = btoa(unescape(encodeURIComponent(newLinksContent)));

    const putRes = await fetch(`https://api.github.com/repos/${repo}/contents/links.txt`, {
      method: 'PUT',
      headers: {
        Accept: 'application/vnd.github.v3+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: commitMessage,
        content: base64Content,
        sha,
        branch: DEFAULT_GITHUB_BRANCH,
      }),
    });

    if (!putRes.ok) {
      const errData = await putRes.json().catch(() => ({}));
      return {
        ok: false,
        committedToGitHub: false,
        error: errData.message || `GitHub API HTTP ${putRes.status}`,
      };
    }

    return { ok: true, committedToGitHub: true };
  } catch (err) {
    return { ok: false, committedToGitHub: false, error: String(err) };
  }
}

/**
 * Triggers the GitHub Actions `voe_keepalive.yml` workflow directly via the GitHub API.
 */
export async function triggerGitHubActionsWorkflow(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const repo = getSavedGitHubRepo();
  const token = getSavedGitHubToken();

  if (!token) {
    return {
      ok: false,
      error:
        'GitHub Token nahi mila! Direct API trigger ke liye GitHub Token dalein ya "Open GitHub Actions" button se 1-click run karein.',
    };
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/voe_keepalive.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github.v3+json',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: DEFAULT_GITHUB_BRANCH }),
      }
    );

    if (res.status === 204 || res.ok) {
      return { ok: true };
    }

    const errData = await res.json().catch(() => ({}));
    return {
      ok: false,
      error: errData.message || `GitHub Actions API HTTP ${res.status}`,
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/**
 * Applies bulk add/remove/raw changes to a current links.txt string.
 */
export function applyBulkLinksMutation(
  currentContent: string,
  mutation: {
    rawContent?: string;
    addUrl?: string;
    removeNormalizedUrl?: string;
  }
): { ok: boolean; nextContent: string; addedCount: number; error?: string } {
  if (typeof mutation.rawContent === 'string') {
    const entries = parseLinksTxt(mutation.rawContent);
    return { ok: true, nextContent: mutation.rawContent, addedCount: entries.length };
  }

  if (typeof mutation.addUrl === 'string') {
    const bulkExtracted = extractBulkVoeUrls(mutation.addUrl);
    if (bulkExtracted.length === 0) {
      return {
        ok: false,
        nextContent: currentContent,
        addedCount: 0,
        error:
          'Invalid voe.sx URL(s). Please paste valid links like https://voe.sx/109moqjmxfga (one per line for bulk).',
      };
    }

    const existingEntries = parseLinksTxt(currentContent);
    const existingNormSet = new Set(existingEntries.map((e) => e.normalizedUrl));
    const updatedList = [...existingEntries.map((e) => e.originalUrl)];
    let addedCount = 0;

    for (const item of bulkExtracted) {
      if (!existingNormSet.has(item.normalizedUrl)) {
        existingNormSet.add(item.normalizedUrl);
        updatedList.push(item.originalUrl);
        addedCount += 1;
      }
    }

    return {
      ok: true,
      nextContent: serializeLinksTxt(updatedList),
      addedCount,
    };
  }

  if (typeof mutation.removeNormalizedUrl === 'string') {
    const existingEntries = parseLinksTxt(currentContent);
    const filtered = existingEntries
      .filter((e) => e.normalizedUrl !== mutation.removeNormalizedUrl)
      .map((e) => e.originalUrl);
    return {
      ok: true,
      nextContent: serializeLinksTxt(filtered),
      addedCount: 0,
    };
  }

  return { ok: true, nextContent: currentContent, addedCount: 0 };
}
