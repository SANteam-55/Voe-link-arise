import { useEffect, useState, useCallback } from 'react';
import { Shield, Terminal, FileCode2, BookOpen, Play, Loader2 } from 'lucide-react';
import type { RepoStatusPayload } from './types/repo';
import { parseLinksTxt } from './utils/voeRules';
import {
  fetchGitHubRepoState,
  commitLinksTxtToGitHub,
  triggerGitHubActionsWorkflow,
  applyBulkLinksMutation,
  DEFAULT_GITHUB_REPO,
} from './utils/githubRepoClient';
import { LinksManagerView } from './components/LinksManagerView';
import { DecoyAndAuditView } from './components/DecoyAndAuditView';
import { RepoFilesView } from './components/RepoFilesView';
import { ControlGuideView } from './components/ControlGuideView';

type ActiveTab = 'links' | 'audit' | 'files' | 'guide';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('links');
  const [repoState, setRepoState] = useState<RepoStatusPayload | null>(null);
  const [isGitHubPagesMode, setIsGitHubPagesMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingUrlInput, setPendingUrlInput] = useState('');

  const fetchRepoStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/repo/status');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data: RepoStatusPayload = await res.json();
        setRepoState(data);
        setIsGitHubPagesMode(false);
        setError(null);
        setLoading(false);
        return;
      }
      throw new Error('Static host detected; switching to GitHub Pages mode');
    } catch {
      // Fallback to GitHub Pages Live Mode (reads directly from SANteam-55/Voe-link-arise)
      try {
        const ghState = await fetchGitHubRepoState();
        setRepoState(ghState);
        setIsGitHubPagesMode(true);
        setError(null);
      } catch (ghErr) {
        setError(String(ghErr));
      } finally {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchRepoStatus();
  }, [fetchRepoStatus]);

  // Poll every 1.5s while the real 50-second Chromium runner is active
  const isRunningReal = Boolean(repoState?.liveRun?.isRunning);

  useEffect(() => {
    if (!isRunningReal || isGitHubPagesMode) return;
    const timer = setInterval(() => {
      fetchRepoStatus();
    }, 1500);
    return () => clearInterval(timer);
  }, [isRunningReal, isGitHubPagesMode, fetchRepoStatus]);

  const applyGitHubPagesLocalUpdate = async (nextLinksContent: string) => {
    await commitLinksTxtToGitHub(nextLinksContent);
    setRepoState((prev) => {
      if (!prev) return prev;
      const nextFiles = prev.files.map((f) =>
        f.id === 'links'
          ? {
              ...f,
              exists: true,
              content: nextLinksContent,
              lineCount: nextLinksContent.split(/\r?\n/).length,
              byteSize: new Blob([nextLinksContent]).size,
            }
          : f
      );
      return {
        ...prev,
        files: nextFiles,
        parsedLinks: parseLinksTxt(nextLinksContent),
      };
    });
  };

  const handleAddLink = async (url: string): Promise<{ ok: boolean; error?: string }> => {
    if (isGitHubPagesMode && repoState) {
      const currentContent = repoState.files.find((f) => f.id === 'links')?.content || '';
      const mut = applyBulkLinksMutation(currentContent, { addUrl: url });
      if (!mut.ok) {
        return { ok: false, error: mut.error };
      }
      await applyGitHubPagesLocalUpdate(mut.nextContent);
      return { ok: true };
    }

    try {
      const res = await fetch('/api/repo/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addUrl: url }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to add link(s)' };
      }
      setRepoState(data);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  };

  const handleRemoveLink = async (normalizedUrl: string) => {
    if (isGitHubPagesMode && repoState) {
      const currentContent = repoState.files.find((f) => f.id === 'links')?.content || '';
      const mut = applyBulkLinksMutation(currentContent, { removeNormalizedUrl: normalizedUrl });
      if (mut.ok) {
        await applyGitHubPagesLocalUpdate(mut.nextContent);
      }
      return;
    }

    const res = await fetch('/api/repo/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removeNormalizedUrl: normalizedUrl }),
    });
    if (res.ok) {
      const data = await res.json();
      setRepoState(data);
    }
  };

  const handleSaveRawLinks = async (
    rawContent: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (isGitHubPagesMode) {
      await applyGitHubPagesLocalUpdate(rawContent);
      return { ok: true };
    }

    try {
      const res = await fetch('/api/repo/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawContent }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to save links.txt' };
      }
      setRepoState(data);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  };

  const handleStartRealRun = async (
    pendingUrl?: string,
    proxyUrl?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (isGitHubPagesMode && repoState) {
      if (pendingUrl && pendingUrl.trim()) {
        const currentContent = repoState.files.find((f) => f.id === 'links')?.content || '';
        const mut = applyBulkLinksMutation(currentContent, { addUrl: pendingUrl });
        if (!mut.ok) {
          return { ok: false, error: mut.error };
        }
        await applyGitHubPagesLocalUpdate(mut.nextContent);
      }
      const ghTrigger = await triggerGitHubActionsWorkflow();
      setPendingUrlInput('');
      setActiveTab('audit');
      if (!ghTrigger.ok) {
        return {
          ok: false,
          error: `GitHub Pages Mode: Bulk links saved! GitHub Actions par 50s bot chalane ke liye GitHub Token dalein ya https://github.com/${DEFAULT_GITHUB_REPO}/actions par jakar "Run workflow" dabayein.`,
        };
      }
      return { ok: true };
    }

    try {
      const res = await fetch('/api/repo/start-real-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pendingUrl: pendingUrl ?? pendingUrlInput,
          proxyUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to start real Chromium run' };
      }
      setRepoState(data);
      setPendingUrlInput('');
      setActiveTab('audit');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  };

  const linksFileContent =
    repoState?.files.find((f) => f.id === 'links')?.content || '';
  const logFile = repoState?.files.find((f) => f.id === 'log');
  const logFileContent = logFile?.content || '';
  const logFileExists = Boolean(logFile?.exists);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-8 px-6 py-4 border-b border-slate-800 bg-slate-950/90 sticky top-0 z-20 backdrop-blur">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('links');
          }}
          className="text-lg font-bold tracking-tight text-slate-100 font-display whitespace-nowrap shrink-0"
        >
          voe-keeper
        </a>

        {/* Zone 2: 4 concise single-line text navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
        >
          <button
            type="button"
            onClick={() => setActiveTab('links')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              activeTab === 'links'
                ? 'text-slate-100 underline underline-offset-8 decoration-emerald-500 decoration-2'
                : ''
            }`}
          >
            Bulk Links Input (links.txt)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              activeTab === 'audit'
                ? 'text-slate-100 underline underline-offset-8 decoration-emerald-500 decoration-2'
                : ''
            }`}
          >
            Live 50s Runner &amp; Log
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('files')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              activeTab === 'files'
                ? 'text-slate-100 underline underline-offset-8 decoration-emerald-500 decoration-2'
                : ''
            }`}
          >
            Repository Files (5/5)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              activeTab === 'guide'
                ? 'text-slate-100 underline underline-offset-8 decoration-emerald-500 decoration-2'
                : ''
            }`}
          >
            Control Guide &amp; GitHub URL
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={isRunningReal}
            onClick={async () => {
              const res = await handleStartRealRun(pendingUrlInput);
              if (!res.ok) {
                setActiveTab('audit');
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {isRunningReal ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>
                  Playing ({(repoState?.liveRun.progressBarText || '00:00').split(' ')[0]} / 00:50)...
                </span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Run Native 50s Player</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Hero / Repository Readiness Banner & 4-Column Metric Strip */}
        <section className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="text-xs text-slate-400 font-mono">
                <span>Target Platform: voe.sx</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>GitHub Repo: {DEFAULT_GITHUB_REPO}</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>Native Player 00:50 Progress Bar + Bulk Links</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight text-balance">
                VOE.SX 60-Day Inactivity Bypass, Bulk Links Manager &amp; Native 50s Player Runner
              </h1>
            </div>

            {/* Mobile Tab Switcher */}
            <div className="flex md:hidden items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('links')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  activeTab === 'links' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                Bulk Links
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  activeTab === 'audit' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                Live Runner
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('files')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  activeTab === 'files' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                Repo Files
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('guide')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  activeTab === 'guide' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                GitHub Guide
              </button>
            </div>
          </div>

          {/* 4-Column Telemetry / Readiness Strip */}
          {repoState && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-slate-900/50 border border-slate-800 rounded-xl">
                <div className="text-xs text-slate-400">Queued VOE Links (/links.txt)</div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono tabular-nums text-slate-100">
                    {repoState.parsedLinks.length}
                  </span>
                  <span className="text-xs font-mono text-emerald-400">
                    Bulk /e/ Ready
                  </span>
                </div>
              </div>

              <div className="p-4 bg-slate-900/50 border border-slate-800 rounded-xl">
                <div className="text-xs text-slate-400">Last Real Run Status (/last_run.log)</div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                    {repoState.parsedLog.verifiedCount}/{repoState.parsedLog.totalLinks}
                  </span>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {repoState.parsedLog.totalLinks === 0 ? 'Not Run Yet' : 'VERIFIED_40S (50s)'}
                  </span>
                </div>
              </div>

              <div className="p-4 bg-slate-900/50 border border-slate-800 rounded-xl">
                <div className="text-xs text-slate-400">Native Player Progress Bar</div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono tabular-nums text-slate-100">
                    {(repoState.liveRun.progressBarText || '00:00').split(' ')[0]} / 00:50
                  </span>
                  <span className="text-xs font-mono text-emerald-400">
                    Buf Excl: {repoState.liveRun.bufferingSeconds || 0}s
                  </span>
                </div>
              </div>

              <div className="p-4 bg-slate-900/50 border border-slate-800 rounded-xl">
                <div className="text-xs text-slate-400">GitHub Pages &amp; Action Sync</div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                    READY
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    santeam-55.github.io
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Workspace Navigation Bar (Secondary Quick Switch) */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-4">
          <button
            type="button"
            onClick={() => setActiveTab('links')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'links'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>01. Bulk Links Manager (links.txt)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'audit'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>02. Native 50s Player Runner &amp; Log</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('files')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'files'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>03. View All Repository Files</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'guide'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>04. GitHub Panel URL &amp; Control Guide</span>
          </button>
        </div>

        {/* Active View Content */}
        {loading ? (
          <div className="p-12 bg-slate-900/40 border border-slate-800 rounded-xl text-center text-sm text-slate-400">
            Loading voe-keeper repository files...
          </div>
        ) : error ? (
          <div className="p-8 bg-rose-950/30 border border-rose-800 rounded-xl text-sm text-rose-300">
            Failed to load repository state: {error}
          </div>
        ) : (
          repoState && (
            <>
              {activeTab === 'links' && (
                <LinksManagerView
                  parsedLinks={repoState.parsedLinks}
                  rawLinksContent={linksFileContent}
                  pendingUrlInput={pendingUrlInput}
                  onPendingUrlChange={setPendingUrlInput}
                  onAddLink={handleAddLink}
                  onSaveAndRunReal={(url) => handleStartRealRun(url)}
                  onRemoveLink={handleRemoveLink}
                  onSaveRawContent={handleSaveRawLinks}
                  isRunningReal={isRunningReal}
                  isGitHubPagesMode={isGitHubPagesMode}
                />
              )}
              {activeTab === 'audit' && (
                <DecoyAndAuditView
                  parsedLog={repoState.parsedLog}
                  rawLogContent={logFileContent}
                  logFileExists={logFileExists}
                  liveRun={repoState.liveRun}
                  onStartRealRun={(proxyUrl) => handleStartRealRun(pendingUrlInput, proxyUrl)}
                />
              )}
              {activeTab === 'files' && <RepoFilesView files={repoState.files} />}
              {activeTab === 'guide' && <ControlGuideView />}
            </>
          )
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-900 py-5 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            voe-keeper — GitHub Pages Panel: https://santeam-55.github.io/Voe-link-arise/
          </span>
          <span className="font-mono">
            Repo: https://github.com/SANteam-55/Voe-link-arise
          </span>
        </div>
      </footer>
    </div>
  );
}
