import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Save,
  Check,
  AlertCircle,
  ExternalLink,
  FileText,
  Play,
  Copy,
  GitBranch,
  KeyRound,
} from 'lucide-react';
import type { ParsedLinkEntry } from '../utils/voeRules';
import { extractBulkVoeUrls } from '../utils/voeRules';
import {
  DEFAULT_GITHUB_REPO,
  GITHUB_PAGES_PANEL_URL,
  getSavedGitHubToken,
  setSavedGitHubToken,
  commitLinksTxtToGitHub,
} from '../utils/githubRepoClient';

interface LinksManagerViewProps {
  parsedLinks: ParsedLinkEntry[];
  rawLinksContent: string;
  pendingUrlInput: string;
  onPendingUrlChange: (val: string) => void;
  onAddLink: (url: string) => Promise<{ ok: boolean; error?: string }>;
  onSaveAndRunReal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveLink: (normalizedUrl: string) => Promise<void>;
  onSaveRawContent: (rawContent: string) => Promise<{ ok: boolean; error?: string }>;
  isRunningReal: boolean;
  isGitHubPagesMode?: boolean;
}

export const LinksManagerView: React.FC<LinksManagerViewProps> = ({
  parsedLinks,
  rawLinksContent,
  pendingUrlInput,
  onPendingUrlChange,
  onAddLink,
  onSaveAndRunReal,
  onRemoveLink,
  onSaveRawContent,
  isRunningReal,
  isGitHubPagesMode = false,
}) => {
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editorMode, setEditorMode] = useState<'table' | 'raw'>('table');
  const [draftRaw, setDraftRaw] = useState(rawLinksContent);
  const [rawSavedBanner, setRawSavedBanner] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState(false);

  const [ghToken, setGhToken] = useState(() => getSavedGitHubToken());
  const [isPushingGh, setIsPushingGh] = useState(false);

  useEffect(() => {
    setDraftRaw(rawLinksContent);
  }, [rawLinksContent]);

  const bulkPreviewItems = pendingUrlInput.trim()
    ? extractBulkVoeUrls(pendingUrlInput)
    : [];

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmed = pendingUrlInput.trim();
    if (!trimmed) {
      setFormError(
        'Pehle apne voe.sx video links niche box mein paste karein (ek ke niche ek bulk mein bhi daal sakte hain).'
      );
      return;
    }

    if (bulkPreviewItems.length === 0) {
      setFormError(
        'Invalid URL format. Example: https://voe.sx/109moqjmxfga (har line par ek link dalein).'
      );
      return;
    }

    setIsSubmitting(true);
    const result = await onAddLink(trimmed);
    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(result.error || 'Could not add links to links.txt');
      return;
    }

    const addedCount = bulkPreviewItems.length;
    onPendingUrlChange('');
    setFormSuccess(
      `Successfully added ${addedCount} ${addedCount === 1 ? 'link' : 'bulk links'} to /links.txt (Auto-normalized to /e/ format)!`
    );
    setTimeout(() => setFormSuccess(null), 5000);
  };

  const handleSaveAndRunClick = async () => {
    setFormError(null);
    setFormSuccess(null);

    const trimmed = pendingUrlInput.trim();
    if (!trimmed && parsedLinks.length === 0) {
      setFormError('Pehle apne asli voe.sx video links niche box mein paste karein!');
      return;
    }

    setIsSubmitting(true);
    const res = await onSaveAndRunReal(trimmed);
    setIsSubmitting(false);

    if (!res.ok) {
      setFormError(res.error || 'Failed to start real Chromium run');
    } else {
      onPendingUrlChange('');
    }
  };

  const handleRawSave = async () => {
    setFormError(null);
    setIsSubmitting(true);
    const result = await onSaveRawContent(draftRaw);
    setIsSubmitting(false);

    if (result.ok) {
      setRawSavedBanner(true);
      setTimeout(() => setRawSavedBanner(false), 3000);
    } else {
      setFormError(result.error || 'Failed to write /links.txt');
    }
  };

  const handleCopyLinksTxt = async () => {
    try {
      await navigator.clipboard.writeText(rawLinksContent);
      setCopiedBanner(true);
      setTimeout(() => setCopiedBanner(false), 3000);
    } catch {}
  };

  const handleDirectPushToGitHub = async () => {
    setFormError(null);
    setFormSuccess(null);
    setSavedGitHubToken(ghToken);

    if (!ghToken.trim()) {
      await handleCopyLinksTxt();
      setFormSuccess(
        'links.txt clipboard mein copy ho gaya hai! Niche "Edit links.txt on GitHub" par click karke paste aur commit kar dein, ya direct push ke liye GitHub Token dalein.'
      );
      return;
    }

    setIsPushingGh(true);
    const res = await commitLinksTxtToGitHub(
      rawLinksContent,
      `chore: update ${parsedLinks.length} voe links via VOE-Keeper panel`
    );
    setIsPushingGh(false);

    if (!res.ok) {
      setFormError(`GitHub Push Failed: ${res.error}`);
    } else {
      setFormSuccess(
        `Successfully pushed ${parsedLinks.length} link(s) directly to https://github.com/${DEFAULT_GITHUB_REPO}/blob/main/links.txt!`
      );
      setTimeout(() => setFormSuccess(null), 5000);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            01. Bulk Video Links Input Manager (links.txt)
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Ab aap ek saath <strong>Bulk mein (ek ke niche ek)</strong> kitne bhi{' '}
            <code className="text-slate-200">voe.sx</code> video links paste karke add kar sakte hain.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setEditorMode('table')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              editorMode === 'table'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Structured Link List ({parsedLinks.length})
          </button>
          <button
            type="button"
            onClick={() => setEditorMode('raw')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              editorMode === 'raw'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Raw links.txt File
          </button>
        </div>
      </div>

      {/* GitHub Panel Path & Direct Repo Sync Banner for SANteam-55/Voe-link-arise */}
      <div className="p-4 bg-slate-900/80 border border-emerald-500/30 rounded-xl space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-400">
              <GitBranch className="w-4 h-4 shrink-0" />
              <span>Connected GitHub Repository: https://github.com/{DEFAULT_GITHUB_REPO}</span>
              {isGitHubPagesMode && (
                <span className="px-2 py-0.5 bg-emerald-950 border border-emerald-700 rounded text-emerald-300 font-mono">
                  Running on GitHub Pages
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300">
              GitHub par push karne ke baad is Visual Panel ka direct GitHub Pages URL path:{' '}
              <a
                href={GITHUB_PAGES_PANEL_URL}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-emerald-400 underline hover:text-emerald-300 break-all"
              >
                {GITHUB_PAGES_PANEL_URL}
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLinksTxt}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 transition-colors whitespace-nowrap"
            >
              {copiedBanner ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied links.txt!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy links.txt</span>
                </>
              )}
            </button>

            <a
              href={`https://github.com/${DEFAULT_GITHUB_REPO}/edit/main/links.txt`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Edit links.txt on GitHub</span>
            </a>

            <a
              href={`https://github.com/${DEFAULT_GITHUB_REPO}/actions`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-medium rounded-lg border border-slate-700 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open GitHub Actions</span>
            </a>
          </div>
        </div>

        {/* Optional 1-Click Direct GitHub Commit Bar */}
        <div className="pt-2.5 border-t border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="password"
              value={ghToken}
              onChange={(e) => {
                setGhToken(e.target.value);
                setSavedGitHubToken(e.target.value);
              }}
              placeholder="Optional: GitHub Personal Access Token (ghp_...) for 1-Click Direct Push from Panel to SANteam-55/Voe-link-arise"
              className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="button"
            disabled={isPushingGh}
            onClick={handleDirectPushToGitHub}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>
              {isPushingGh
                ? 'Pushing to GitHub...'
                : ghToken.trim()
                  ? 'Push links.txt Directly to GitHub'
                  : 'Copy links.txt for GitHub'}
            </span>
          </button>
        </div>
      </div>

      {/* Bulk Add Links Form */}
      <form
        onSubmit={handleAddSubmit}
        className="p-5 bg-slate-900/70 border border-slate-800 rounded-xl space-y-4"
      >
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <label
              htmlFor="voe-link-input"
              className="block text-xs font-semibold text-slate-200"
            >
              Paste Your Real VOE.SX Video URL (Normal or Embed Format — Single or Bulk 1 Per Line)
            </label>
            <span className="text-xs font-mono text-emerald-400">
              {bulkPreviewItems.length > 0
                ? `${bulkPreviewItems.length} valid VOE link(s) detected in box`
                : 'Supports 1 or 100+ links one below another'}
            </span>
          </div>

          <textarea
            id="voe-link-input"
            rows={4}
            value={pendingUrlInput}
            onChange={(e) => {
              onPendingUrlChange(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder={`https://voe.sx/109moqjmxfga\nhttps://voe.sx/q9p7sghyyluz\nhttps://voe.sx/4m3c77kadafu`}
            className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-mono leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-400">
              Tip: Aap normal links (<code className="text-slate-300">https://voe.sx/id</code>) ek ke niche ek lagakar bulk mein add kar sakte hain — system sabko apne aap <code className="text-emerald-400">/e/id</code> mein convert kar lega.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="submit"
                disabled={isSubmitting || isRunningReal}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {bulkPreviewItems.length > 1
                    ? `Add ${bulkPreviewItems.length} Bulk Links to links.txt`
                    : 'Add to links.txt'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSaveAndRunClick}
                disabled={isSubmitting || isRunningReal}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                <span>
                  {isRunningReal
                    ? 'Native 50s Player Running...'
                    : bulkPreviewItems.length > 1
                      ? `Save ${bulkPreviewItems.length} Links & Run 50s Browser`
                      : 'Save & Run Native 50s Browser'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Bulk URL Normalizer Preview */}
        {pendingUrlInput.trim() && (
          <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs">
            <div className="text-slate-400 font-medium">
              Bulk URL Normalizer Output ({bulkPreviewItems.length} valid):
            </div>
            {bulkPreviewItems.length > 0 ? (
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                {bulkPreviewItems.map((item) => (
                  <span
                    key={item.normalizedUrl}
                    className="px-2.5 py-1 bg-slate-950 border border-slate-800 rounded font-mono text-emerald-400"
                  >
                    {item.normalizedUrl}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-amber-400 block">
                Waiting for valid voe.sx/{'{id}'} video links (e.g. https://voe.sx/109moqjmxfga)
              </span>
            )}
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="flex items-center gap-2 text-xs text-rose-400 pt-1"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {formSuccess && (
          <div
            role="status"
            className="flex items-center gap-2 text-xs text-emerald-400 pt-1"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{formSuccess}</span>
          </div>
        )}
      </form>

      {editorMode === 'table' ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Active Videos Queued in /links.txt</span>
            <span className="font-mono tabular-nums">
              {parsedLinks.length} {parsedLinks.length === 1 ? 'link' : 'links'} active · Native 00:50 Progress Bar per link
            </span>
          </div>

          {parsedLinks.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">
                Abhi /links.txt mein koi link nahi hai
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Upar box mein apne asli <code className="text-slate-200">voe.sx</code> video links (ek ke niche ek bulk mein) paste karein aur{' '}
                <strong className="text-emerald-400">&quot;Add Bulk Links to links.txt&quot;</strong> dabayein.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400 bg-slate-950/50">
                    <th className="py-3 px-4 font-medium w-16">#</th>
                    <th className="py-3 px-4 font-medium">Raw Input in links.txt</th>
                    <th className="py-3 px-4 font-medium">Normalized Embed Target</th>
                    <th className="py-3 px-4 font-medium">Video ID</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {parsedLinks.map((item, idx) => (
                    <tr
                      key={item.normalizedUrl}
                      className="hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300">
                        {item.originalUrl}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-emerald-400">
                        <div className="flex items-center gap-2">
                          <span>{item.normalizedUrl}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-400 font-sans">
                            {item.wasNormalized ? 'Auto-converted to /e/' : 'Embed ready'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300 tabular-nums">
                        {item.videoId}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-3">
                          <a
                            href={item.normalizedUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Open ${item.videoId} in new tab`}
                            className="text-slate-400 hover:text-slate-200 transition-colors"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onRemoveLink(item.normalizedUrl)}
                            aria-label={`Remove ${item.videoId} from links.txt`}
                            className="text-slate-400 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <label
                htmlFor="raw-links-textarea"
                className="text-xs font-medium text-slate-300"
              >
                Direct File Editor — /links.txt
              </label>
              <p className="text-xs text-slate-400 mt-0.5">
                Supports one voe.sx URL per line, # comments, and blank lines.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRawSave}
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {rawSavedBanner ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Saved to /links.txt</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Raw links.txt</span>
                </>
              )}
            </button>
          </div>

          <textarea
            id="raw-links-textarea"
            rows={12}
            value={draftRaw}
            onChange={(e) => setDraftRaw(e.target.value)}
            className="w-full p-4 bg-slate-950 border border-slate-800 rounded-lg font-mono text-xs text-slate-200 leading-relaxed focus:outline-none focus:border-emerald-500"
          />
        </div>
      )}
    </div>
  );
};
