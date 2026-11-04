import React, { useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Play,
  Search,
  AlertTriangle,
  MonitorPlay,
  Loader2,
} from 'lucide-react';
import type { ParsedAuditLog } from '../utils/voeRules';
import { inspectNetworkUrl } from '../utils/voeRules';
import type { LiveRunProgress } from '../server/realVoeRunner';

interface DecoyAndAuditViewProps {
  parsedLog: ParsedAuditLog;
  rawLogContent: string;
  logFileExists: boolean;
  liveRun: LiveRunProgress;
  onStartRealRun: (proxyUrl?: string) => Promise<{ ok: boolean; error?: string }>;
}

const PRESET_TEST_URLS = [
  {
    label: 'Real VOE HLS Segment (.ts)',
    url: 'https://delivery-node-04.vtbe.to/engine/hls-vod-02/videos/x7k9m2p4q8w1/seg-4.ts',
  },
  {
    label: 'Real VOE Master Playlist (.m3u8)',
    url: 'https://vtbe.to/hls-vod-01/files/videos/v3n8r5t2y6u9/master.m3u8',
  },
  {
    label: 'Big Buck Bunny Decoy Trap (.m3u8)',
    url: 'https://cdn.voe-network.to/test-videos/big_buck_bunny_720p.mp4.m3u8',
  },
];

export const DecoyAndAuditView: React.FC<DecoyAndAuditViewProps> = ({
  parsedLog,
  rawLogContent,
  logFileExists,
  liveRun,
  onStartRealRun,
}) => {
  const [proxyInput, setProxyInput] = useState('');
  const [runError, setRunError] = useState<string | null>(null);
  const [testUrl, setTestUrl] = useState(
    'https://delivery-node-04.vtbe.to/engine/hls-vod-02/videos/x7k9m2p4q8w1/seg-4.ts'
  );

  const inspection = inspectNetworkUrl(testUrl, 200);

  const handleStartClick = async () => {
    setRunError(null);
    const res = await onStartRealRun(proxyInput.trim() || undefined);
    if (!res.ok) {
      setRunError(res.error || 'Could not start real Chromium run');
    }
  };

  const targetSec = liveRun.targetSeconds || 50;
  const progressPercent = Math.min(100, Math.round((liveRun.elapsedSeconds / targetSec) * 100));
  const playerStateLabel = (liveRun.playerState || 'idle').toUpperCase();
  const progressBarUi = liveRun.progressBarText || '00:00';

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            02. Native Player 50s Progress Bar Runner &amp; Buffering Guard (/last_run.log)
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Advanced Chromium Player Listeners: Alag se segments fetch karne ke bajaye ab VOE ke khud ke video player ke andar video play hota hai. Jab tak player ke progress bar mein poore <strong>00:50 (50 seconds)</strong> complete nahi ho jate tab tak agla link chalu nahi hota, aur is beech jitni bhi buffering hoti hai woh 100% exclude rehti hai!
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <input
            type="text"
            value={proxyInput}
            onChange={(e) => setProxyInput(e.target.value)}
            placeholder="Optional PROXY_URL (http://user:pass@host:port)"
            aria-label="Optional Proxy URL"
            className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 w-full sm:w-72"
          />
          <button
            type="button"
            disabled={liveRun.isRunning}
            onClick={handleStartClick}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {liveRun.isRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>
                  Playing ({progressBarUi.split(' ')[0]} / 00:{targetSec})...
                </span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Start Native Player 50s Run</span>
              </>
            )}
          </button>
        </div>
      </div>

      {runError && (
        <div
          role="alert"
          className="p-4 bg-rose-950/40 border border-rose-800 rounded-xl text-xs text-rose-300"
        >
          {runError}
        </div>
      )}

      {/* LIVE CHROMIUM MONITOR (Shown while running OR after a run has events) */}
      {(liveRun.isRunning || liveRun.events.length > 0) && (
        <div className="p-5 bg-slate-900/70 border border-slate-800 rounded-xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <MonitorPlay className="w-4 h-4 text-emerald-400" />
                <span className="text-sm font-semibold text-slate-100">
                  Live Chromium Native Player — Phase: {liveRun.phase}
                </span>
              </div>
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                <span>
                  Link {liveRun.currentLinkIndex}/{liveRun.totalLinks}:{' '}
                  {liveRun.currentUrl || 'Initializing...'}
                </span>
                <span className="mx-2 text-slate-600">·</span>
                <span>Domain: {liveRun.resolvedDomain || 'Resolving...'}</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>
                  Player State:{' '}
                  <strong
                    className={
                      playerStateLabel === 'PLAYING'
                        ? 'text-emerald-400'
                        : playerStateLabel === 'BUFFERING'
                          ? 'text-amber-400'
                          : 'text-slate-300'
                    }
                  >
                    {playerStateLabel === 'BUFFERING'
                      ? 'BUFFERING (Timer Paused)'
                      : playerStateLabel}
                  </strong>{' '}
                  ({liveRun.bufferingSeconds || 0}s buffer excluded)
                </span>
              </div>
            </div>

            <div className="text-right font-mono tabular-nums">
              <div className="text-sm font-bold text-emerald-400">
                Progress Bar: {progressBarUi} ({liveRun.videoCurrentTime.toFixed(1)}s / {targetSec}s)
              </div>
              <div className="text-xs text-slate-400">
                Buffered Ahead: {liveRun.bufferedEndSeconds || 0}s · Native TS: {liveRun.tsCount} (m3u8=
                {liveRun.m3u8Count}) · VOE Pings: {liveRun.voePingsCount || 0}/2
              </div>
            </div>
          </div>

          {/* 50-Second Native Player Progress Bar */}
          <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Split View: Live Browser Viewport Screenshot + Real-Time Network & Console Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* Live Chromium Screenshot */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex flex-col">
              <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between text-xs font-mono text-slate-400">
                <span>Live Chromium Viewport (1280x720)</span>
                <span>{liveRun.pageTitle ? liveRun.pageTitle.slice(0, 40) : 'Stealth Mode'}</span>
              </div>
              <div className="flex-1 min-h-[240px] flex items-center justify-center bg-slate-950 p-2">
                {liveRun.liveScreenshotDataUrl ? (
                  <img
                    src={liveRun.liveScreenshotDataUrl}
                    alt="Live Chromium browser viewport showing VOE video player"
                    className="w-full h-auto max-h-[300px] object-contain rounded border border-slate-800"
                  />
                ) : (
                  <div className="text-xs text-slate-500 font-mono text-center p-6">
                    Waiting for first browser frame from Chromium...
                  </div>
                )}
              </div>
            </div>

            {/* Live Network & Playback Log */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex flex-col">
              <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between text-xs font-mono text-slate-400">
                <span>Real-Time Listener, Segment Quota &amp; 50s Loop Log</span>
                <span>{liveRun.events.length} events</span>
              </div>
              <div className="p-3.5 font-mono text-xs space-y-1.5 overflow-y-auto max-h-[300px] flex-1">
                {liveRun.events.map((ev) => (
                  <div key={ev.id} className="leading-relaxed break-all">
                    <span className="text-slate-500">[{ev.time}]</span>{' '}
                    <span
                      className={
                        ev.level === 'DECOY'
                          ? 'text-amber-400 font-semibold'
                          : ev.level === 'ERROR'
                            ? 'text-rose-400 font-semibold'
                            : ev.level === 'HLS'
                              ? 'text-emerald-400'
                              : ev.level === 'REDIRECT'
                                ? 'text-sky-400'
                                : 'text-slate-300'
                      }
                    >
                      {ev.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Parsed Audit Table from /last_run.log */}
      <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">
            Completed Run Audit Results (/last_run.log)
          </span>
          <span className="font-mono tabular-nums">
            Last Run: {parsedLog.lastExecutionTimestamp} · Verified: {parsedLog.verifiedCount} · Decoy Alerts: {parsedLog.decoyCount} · Failed: {parsedLog.failedCount}
          </span>
        </div>

        {!logFileExists || parsedLog.entries.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-300">
              Abhi tak koi Real 50-Second Run complete nahi hua hai (/last_run.log is empty)
            </p>
            <p className="text-xs text-slate-400 max-w-xl mx-auto">
              Jab aap apna link add karke{' '}
              <strong className="text-emerald-400">&quot;Start Smart 50s Chromium Run&quot;</strong> chalayenge, tab buffering khatam hone ke baad poore 50 seconds + 10 .ts segments verify hokar asli result yahan aayega.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400 bg-slate-950/50">
                  <th className="py-3 px-4 font-medium">Timestamp (UTC)</th>
                  <th className="py-3 px-4 font-medium">Normalized Embed URL</th>
                  <th className="py-3 px-4 font-medium">Resolved Delivery Domain</th>
                  <th className="py-3 px-4 font-medium text-right">Real HLS Segments</th>
                  <th className="py-3 px-4 font-medium text-right">Post-Buffer Playback</th>
                  <th className="py-3 px-4 font-medium text-right">Honest Audit Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs font-mono tabular-nums">
                {parsedLog.entries.map((entry) => (
                  <tr
                    key={`${entry.linkIndex}-${entry.url}`}
                    className="hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3 px-4 text-slate-400">{entry.timestamp}</td>
                    <td className="py-3 px-4 text-emerald-300">{entry.url}</td>
                    <td className="py-3 px-4 text-slate-300">{entry.finalDomain}</td>
                    <td className="py-3 px-4 text-right text-slate-300">
                      {entry.segments} (m3u8={entry.m3u8Count}, ts={entry.tsCount})
                    </td>
                    <td className="py-3 px-4 text-right text-slate-200">
                      {entry.playbackSeconds.toFixed(1)}s
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {entry.status === 'VERIFIED_40S' && (
                        <span className="text-emerald-400">VERIFIED_40S (50s+ SAFE)</span>
                      )}
                      {entry.status === 'DECOY_WARNING' && (
                        <span className="text-amber-400">DECOY_WARNING</span>
                      )}
                      {entry.status === 'FAILED' && (
                        <span className="text-rose-400">FAILED</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Raw last_run.log file output */}
      {logFileExists && rawLogContent && (
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-slate-300">
              Raw /last_run.log File
            </span>
            <span className="font-mono">chore: update voe keepalive log [skip ci]</span>
          </div>
          <pre className="p-4 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
            {rawLogContent}
          </pre>
        </div>
      )}

      {/* Optional Filter Rule Sandbox */}
      <div className="p-5 bg-slate-900/40 border border-slate-800 rounded-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">
              Optional Filter Rule Sandbox (Test How Bot Detects Decoy vs Real HLS URLs)
            </h3>
            <p className="text-xs text-slate-400">
              Check how the network listener classifies internal <code className="text-slate-300">.ts/.m3u8</code> URLs vs <code className="text-slate-300">big_buck_bunny</code> decoy URLs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_TEST_URLS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setTestUrl(preset.url)}
                className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded text-xs text-slate-300 transition-colors whitespace-nowrap shrink-0"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="stream-inspector-input" className="sr-only">
            Network Stream URL to Inspect
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              id="stream-inspector-input"
              type="text"
              value={testUrl}
              onChange={(e) => setTestUrl(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-lg font-mono text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="p-4 bg-slate-950 border border-slate-800/90 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono">
              {inspection.verdict === 'DECOY_DETECTED' ? (
                <>
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="font-semibold text-amber-400">
                    SANDBOX VERDICT: DECOY_DETECTED (STATUS -&gt; DECOY_WARNING)
                  </span>
                </>
              ) : inspection.verdict === 'REAL_HLS_VERIFIED' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-semibold text-emerald-400">
                    SANDBOX VERDICT: REAL_HLS_VERIFIED (STATUS -&gt; VERIFIED_40S)
                  </span>
                </>
              ) : inspection.verdict === 'VOE_EMBED_READY' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-semibold text-emerald-400">
                    SANDBOX VERDICT: VALID VOE EMBED LINK (READY FOR PLAYWRIGHT)
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="font-semibold text-slate-300">
                    SANDBOX VERDICT: IGNORED (NON-HLS ASSET)
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-slate-400">{inspection.explanation}</p>
          </div>

          <div className="text-xs font-mono text-slate-400 shrink-0 tabular-nums">
            <span>Type: {inspection.segmentType.toUpperCase()}</span>
            <span className="mx-2 text-slate-600">·</span>
            <span>Match: {inspection.matchedKeyword || 'none'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
