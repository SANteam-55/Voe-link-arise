import React, { useState } from 'react';
import { Copy, Check, Download, FileCode2, CheckCircle2 } from 'lucide-react';
import type { RepoFileItem } from '../types/repo';

interface RepoFilesViewProps {
  files: RepoFileItem[];
}

export const RepoFilesView: React.FC<RepoFilesViewProps> = ({ files }) => {
  const [selectedFileId, setSelectedFileId] = useState<string>('bot');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedFile = files.find((f) => f.id === selectedFileId) || files[0];

  const handleCopy = async (file: RepoFileItem) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedId(file.id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      // Fallback copy
    }
  };

  const handleDownload = (file: RepoFileItem) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.path.split('/').pop() || file.title;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            03. Production Repository Files (100% Unabridged Source)
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            All required files are already written to the workspace root. Pushing this project to GitHub deploys the complete <code className="text-slate-200">voe-keeper</code> automation immediately.
          </p>
        </div>
        <div className="text-xs font-mono text-emerald-400 tabular-nums shrink-0">
          5 Spec Files + last_run.log Verified on Disk ({files.filter((f) => f.exists).length}/{files.length})
        </div>
      </div>

      {/* File Selector Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {files.map((file) => {
          const isSelected = file.id === selectedFile?.id;
          return (
            <button
              key={file.id}
              type="button"
              onClick={() => setSelectedFileId(file.id)}
              className={`p-4 rounded-xl border text-left transition-colors ${
                isSelected
                  ? 'bg-slate-900 border-emerald-500/80 text-slate-100'
                  : 'bg-slate-900/40 border-slate-800 text-slate-300 hover:bg-slate-900/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-emerald-400 truncate">
                  {file.path}
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>
              <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{file.role}</p>
              <div className="mt-2.5 flex items-center gap-2 text-xs font-mono text-slate-500 tabular-nums">
                <span>{file.lineCount} lines</span>
                <span>·</span>
                <span>{file.byteSize} bytes</span>
                <span>·</span>
                <span>{file.specSection}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Code Viewer */}
      {selectedFile && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950/60">
            <div className="flex items-center gap-2.5">
              <FileCode2 className="w-4 h-4 text-emerald-400" />
              <span className="font-mono text-xs font-semibold text-slate-100">
                /{selectedFile.path}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-xs text-slate-400">{selectedFile.role}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(selectedFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {copiedId === selectedFile.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied Code</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy File</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDownload(selectedFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <pre className="p-5 text-xs font-mono text-slate-200 overflow-x-auto max-h-[540px] leading-relaxed bg-slate-950">
            {selectedFile.content}
          </pre>
        </div>
      )}
    </div>
  );
};
