import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Save, Check, AlertCircle, ExternalLink, FileText, Play } from 'lucide-react';
import type { ParsedLinkEntry } from '../utils/voeRules';
import { normalizeVoeUrl } from '../utils/voeRules';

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
}) => {
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editorMode, setEditorMode] = useState<'table' | 'raw'>('table');
  const [draftRaw, setDraftRaw] = useState(rawLinksContent);
  const [rawSavedBanner, setRawSavedBanner] = useState(false);

  useEffect(() => {
    setDraftRaw(rawLinksContent);
  }, [rawLinksContent]);

  const liveNormalizedPreview = pendingUrlInput.trim()
    ? normalizeVoeUrl(pendingUrlInput)
    : null;

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmed = pendingUrlInput.trim();
    if (!trimmed) {
      setFormError('Pehle apna voe.sx video link box mein paste karein.');
      return;
    }

    const normalized = normalizeVoeUrl(trimmed);
    if (!normalized) {
      setFormError(
        'Invalid URL format. Enter a link like https://voe.sx/abc123xyz or https://voe.sx/e/abc123xyz'
      );
      return;
    }

    setIsSubmitting(true);
    const result = await onAddLink(trimmed);
    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(result.error || 'Could not add link to links.txt');
      return;
    }

    onPendingUrlChange('');
    setFormSuccess(`Saved to /links.txt as ${normalized}`);
    setTimeout(() => setFormSuccess(null), 4000);
  };

  const handleSaveAndRunClick = async () => {
    setFormError(null);
    setFormSuccess(null);

    const trimmed = pendingUrlInput.trim();
    if (!trimmed && parsedLinks.length === 0) {
      setFormError('Pehle apna asli voe.sx video link niche box mein paste karein!');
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

  return (
    <div className="space-y-8">
      {/* Header & Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            01. Video Links Input Manager (links.txt)
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Apna asli <code className="text-slate-200">voe.sx</code> video link niche box mein dalein aur{' '}
            <strong className="text-emerald-400">&quot;Save &amp; Run Smart 50s Browser&quot;</strong> dabayein.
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

      {/* Add Link Form */}
      <form
        onSubmit={handleAddSubmit}
        className="p-5 bg-slate-900/70 border border-slate-800 rounded-xl space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex-1">
            <label
              htmlFor="voe-link-input"
              className="block text-xs font-medium text-slate-300 mb-2"
            >
              Paste Your Real VOE.SX Video URL (Normal or Embed Format)
            </label>
            <input
              id="voe-link-input"
              type="text"
              value={pendingUrlInput}
              onChange={(e) => {
                onPendingUrlChange(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="https://voe.sx/your_video_id or https://voe.sx/e/your_video_id"
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="submit"
              disabled={isSubmitting || isRunningReal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add to links.txt</span>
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
                  ? 'Smart 50s Browser Running...'
                  : 'Save & Run Smart 50s Browser'}
              </span>
            </button>
          </div>
        </div>

        {/* Live URL Normalizer Preview */}
        {pendingUrlInput.trim() && (
          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">URL Normalizer Output:</span>
            {liveNormalizedPreview ? (
              <span className="font-mono text-emerald-400">{liveNormalizedPreview}</span>
            ) : (
              <span className="text-amber-400">
                Waiting for valid voe.sx/{'{id}'} video identifier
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
              {parsedLinks.length} {parsedLinks.length === 1 ? 'link' : 'links'} active · Smart 50s Post-Buffer + 10+ TS Segments per link
            </span>
          </div>

          {parsedLinks.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">
                Abhi /links.txt mein koi link nahi hai (Zero Dummy Links)
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Maine saare sample/dummy links hata diye hain. Upar box mein apna asli{' '}
                <code className="text-slate-200">voe.sx</code> video link paste karein aur{' '}
                <strong className="text-emerald-400">&quot;Save &amp; Run Real 40s Browser&quot;</strong> dabayein.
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
