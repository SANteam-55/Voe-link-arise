export interface ParsedLinkEntry {
  lineNumber: number;
  originalUrl: string;
  normalizedUrl: string;
  videoId: string;
  wasNormalized: boolean;
}

export interface StreamInspectionResult {
  url: string;
  status: number;
  isMediaUrl: boolean;
  verdict: 'DECOY_DETECTED' | 'REAL_HLS_VERIFIED' | 'VOE_EMBED_READY' | 'IGNORED';
  matchedKeyword: string | null;
  segmentType: 'm3u8' | 'ts' | 'mp4' | 'embed' | 'other';
  explanation: string;
}

export interface AuditLogEntry {
  timestamp: string;
  linkIndex: number;
  url: string;
  finalDomain: string;
  segments: number;
  m3u8Count: number;
  tsCount: number;
  playbackSeconds: number;
  status: 'VERIFIED_40S' | 'DECOY_WARNING' | 'FAILED';
}

export interface ParsedAuditLog {
  lastExecutionTimestamp: string;
  totalLinks: number;
  verifiedCount: number;
  decoyCount: number;
  failedCount: number;
  entries: AuditLogEntry[];
}

export interface SmartQuotaCheckResult {
  timerCompleted: boolean;
  segmentsCompleted: boolean;
  readyForNextLink: boolean;
  missingTsSegments: number;
  expectedTsSegments: number;
}

export const TARGET_PLAYBACK_SECONDS = 50;
export const MIN_REQUIRED_TS_SEGMENTS = 5;

export const DECOY_KEYWORDS = [
  'bigbuckbunny',
  'big_buck_bunny',
  'bbb',
  'test-videos',
  'sample',
] as const;

export const REAL_STREAM_KEYWORDS = [
  'hls-vod',
  '/files/videos/',
  '.m3u8',
  '.ts',
] as const;

/**
 * Formats a playback position in seconds into MM:SS progress bar format (e.g., 50.3 -> "00:50").
 */
export function formatProgressBarTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Calculates how many .ts segments should be loaded by VOE's native player for a given
 * post-buffering playback duration (VOE segments are ~10-12s each => 5 segments for 50s).
 */
export function calculateExpectedTsSegments(
  targetPlaybackSeconds: number = TARGET_PLAYBACK_SECONDS,
  secondsPerSegment: number = 10
): number {
  return Math.max(1, Math.ceil(targetPlaybackSeconds / Math.max(1, secondsPerSegment)));
}

/**
 * Checks whether both the native player's progress bar timer (50s, excluding buffering)
 * AND the expected .ts segment quota have completed so the bot can safely move to the next link.
 */
export function checkSmartPlaybackAndSegmentQuota(
  nativePlayerSeconds: number,
  tsSegmentsLoaded: number,
  decoyDetected: boolean,
  targetPlaybackSeconds: number = TARGET_PLAYBACK_SECONDS,
  expectedTsSegments: number = MIN_REQUIRED_TS_SEGMENTS
): SmartQuotaCheckResult {
  const timerCompleted = nativePlayerSeconds >= targetPlaybackSeconds;
  const segmentsCompleted = tsSegmentsLoaded >= expectedTsSegments;
  const missingTsSegments = Math.max(0, expectedTsSegments - tsSegmentsLoaded);

  return {
    timerCompleted,
    segmentsCompleted,
    readyForNextLink: !decoyDetected && timerCompleted && segmentsCompleted,
    missingTsSegments,
    expectedTsSegments,
  };
}

/**
 * Normalizes any standard https://voe.sx/{id} or https://voe.sx/e/{id} link
 * into the canonical https://voe.sx/e/{id} embed format.
 */
export function normalizeVoeUrl(rawUrl: string): string | null {
  let cleaned = rawUrl.trim();
  if (!cleaned || cleaned.startsWith('#')) {
    return null;
  }

  const inlineCommentIdx = cleaned.indexOf(' #');
  if (inlineCommentIdx !== -1) {
    cleaned = cleaned.slice(0, inlineCommentIdx).trim();
  }

  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = 'https://' + cleaned;
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return null;
  }

  let host = parsed.hostname.toLowerCase();
  if (host.startsWith('www.')) {
    host = host.slice(4);
  }

  if (!host.includes('.')) {
    return null;
  }

  const pathParts = parsed.pathname.split('/').filter(Boolean);
  if (pathParts.length === 0) {
    return null;
  }

  let videoId = '';
  const firstSegment = pathParts[0].toLowerCase();
  if (
    (firstSegment === 'e' || firstSegment === 'embed' || firstSegment === 'd') &&
    pathParts.length >= 2
  ) {
    videoId = pathParts[1];
  } else {
    videoId = pathParts[0];
  }

  videoId = videoId.replace(/\.html?$/i, '').trim();
  if (!videoId || !/^[a-zA-Z0-9_-]{4,64}$/.test(videoId)) {
    return null;
  }

  const targetHost = host.includes('voe') ? 'voe.sx' : host;
  return `https://${targetHost}/e/${videoId}`;
}

export function extractVideoId(normalizedUrl: string): string {
  const parts = normalizedUrl.split('/e/');
  return parts[1] || normalizedUrl;
}

export interface BulkExtractedLink {
  originalUrl: string;
  normalizedUrl: string;
  videoId: string;
}

/**
 * Extracts and normalizes multiple voe.sx links from a bulk multi-line or
 * whitespace/comma-separated string, deduplicating by normalized embed URL.
 */
export function extractBulkVoeUrls(rawBulkInput: string): BulkExtractedLink[] {
  const results: BulkExtractedLink[] = [];
  const seen = new Set<string>();

  const lines = rawBulkInput.split(/\r?\n/);
  for (const rawLine of lines) {
    const stripped = rawLine.trim();
    if (!stripped || stripped.startsWith('#')) {
      continue;
    }

    const withoutComment = stripped.includes(' #')
      ? stripped.slice(0, stripped.indexOf(' #')).trim()
      : stripped;

    // Support multiple URLs on the same line separated by spaces or commas as well
    const tokens = withoutComment
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    for (const token of tokens) {
      const normalized = normalizeVoeUrl(token);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        results.push({
          originalUrl: token,
          normalizedUrl: normalized,
          videoId: extractVideoId(normalized),
        });
      }
    }
  }

  return results;
}

/**
 * Parses links.txt content, ignoring blank lines and # comments,
 * deduplicating normalized embed URLs.
 */
export function parseLinksTxt(content: string): ParsedLinkEntry[] {
  const lines = content.split(/\r?\n/);
  const entries: ParsedLinkEntry[] = [];
  const seen = new Set<string>();

  lines.forEach((rawLine, index) => {
    const stripped = rawLine.trim();
    if (!stripped || stripped.startsWith('#')) {
      return;
    }

    const normalized = normalizeVoeUrl(stripped);
    if (!normalized || seen.has(normalized)) {
      return;
    }

    seen.add(normalized);
    entries.push({
      lineNumber: index + 1,
      originalUrl: stripped.split(' #')[0].trim(),
      normalizedUrl: normalized,
      videoId: extractVideoId(normalized),
      wasNormalized: stripped.split(' #')[0].trim() !== normalized,
    });
  });

  return entries;
}

/**
 * Serializes a list of URLs back into a clean links.txt with Hindi/Hinglish header.
 */
export function serializeLinksTxt(urls: string[]): string {
  const header = [
    '# ==============================================================================',
    '# VOE.SX (voe-keeper) — Video Links Input File',
    '# ==============================================================================',
    '# Instructions (Hinglish):',
    '# - Har line par ek voe.sx video link dalein (https://voe.sx/{id} ya https://voe.sx/e/{id}).',
    "# - '#' se shuru hone wali lines comments hain (bot inhe ignore karega).",
    '# - Blank lines automatically ignore ho jati hain.',
    '# - Normal links (https://voe.sx/abc123xyz) ko bot khud https://voe.sx/e/abc123xyz',
    '#   embed format mein convert kar lega.',
    '# ==============================================================================',
    '',
  ];

  const validLines = urls
    .map((u) => u.trim())
    .filter((u) => u.length > 0 && !u.startsWith('#'));

  return [...header, ...validLines, ''].join('\n');
}

/**
 * Inspects a network response URL (or VOE page link) and HTTP status according to
 * Section 3.4 & 5 of the VOE-Keeper specification (Big Buck Bunny Decoy Trap vs Real HLS).
 */
export function inspectNetworkUrl(url: string, status: number = 200): StreamInspectionResult {
  const trimmed = url.trim();
  const urlLower = trimmed.toLowerCase();

  for (const kw of DECOY_KEYWORDS) {
    if (urlLower.includes(kw)) {
      const segmentType: 'm3u8' | 'ts' | 'mp4' | 'other' = urlLower.includes('.m3u8')
        ? 'm3u8'
        : urlLower.includes('.ts')
          ? 'ts'
          : urlLower.includes('.mp4')
            ? 'mp4'
            : 'other';
      return {
        url: trimmed,
        status,
        isMediaUrl: true,
        verdict: 'DECOY_DETECTED',
        matchedKeyword: kw,
        segmentType,
        explanation: `CRITICAL: Anti-bot "Big Buck Bunny" decoy trap detected via keyword "${kw}". Playing this stream does NOT reset VOE's 60-day timer!`,
      };
    }
  }

  const segmentType: 'm3u8' | 'ts' | 'mp4' | 'other' = urlLower.includes('.m3u8')
    ? 'm3u8'
    : urlLower.includes('.ts')
      ? 'ts'
      : urlLower.includes('.mp4')
        ? 'mp4'
        : 'other';

  const isMediaUrl =
    segmentType !== 'other' ||
    urlLower.includes('hls-vod') ||
    urlLower.includes('/files/videos/');

  if (isMediaUrl && (status === 200 || status === 206)) {
    const matchedReal =
      REAL_STREAM_KEYWORDS.find((kw) => urlLower.includes(kw)) || segmentType;
    return {
      url: trimmed,
      status,
      isMediaUrl: true,
      verdict: 'REAL_HLS_VERIFIED',
      matchedKeyword: matchedReal,
      segmentType,
      explanation: `Genuine VOE media segment verified (HTTP ${status}, matched "${matchedReal}"). Increments real_segments_loaded.`,
    };
  }

  const normalizedEmbed = normalizeVoeUrl(trimmed);
  if (normalizedEmbed) {
    return {
      url: trimmed,
      status,
      isMediaUrl: false,
      verdict: 'VOE_EMBED_READY',
      matchedKeyword: '/e/',
      segmentType: 'embed',
      explanation: `Valid VOE video link! Bot will normalize this to ${normalizedEmbed}, wait for buffering to finish, and stream 50s + 10 .ts segments.`,
    };
  }

  return {
    url: trimmed,
    status,
    isMediaUrl: false,
    verdict: 'IGNORED',
    matchedKeyword: null,
    segmentType: 'other',
    explanation: 'Non-media asset request (ignored by stream inspector).',
  };
}

/**
 * Evaluates the View Gate rule: requires real segments > 0, zero decoy,
 * and >= 35s (target 50s post-buffering) playback.
 */
export function evaluatePlaybackGate(
  currentTime: number,
  activeSeconds: number,
  realSegmentsLoaded: number,
  decoyDetected: boolean
): 'VERIFIED_40S' | 'DECOY_WARNING' | 'FAILED' {
  if (decoyDetected) {
    return 'DECOY_WARNING';
  }
  if (realSegmentsLoaded > 0 && (currentTime >= 35 || activeSeconds >= 35)) {
    return 'VERIFIED_40S';
  }
  return 'FAILED';
}

/**
 * Parses last_run.log into structured metrics and per-link audit entries.
 */
export function parseLastRunLog(logContent: string): ParsedAuditLog {
  const lines = logContent.split(/\r?\n/);
  let lastExecutionTimestamp = 'Never';
  const entries: AuditLogEntry[] = [];

  for (const line of lines) {
    const tsMatch = line.match(/^#\s*Last Execution Timestamp\s*:\s*(.+)$/i);
    if (tsMatch) {
      lastExecutionTimestamp = tsMatch[1].trim();
      continue;
    }

    const entryMatch = line.match(
      /^\[([^\]]+)\]\s*LINK\s*#(\d+)\s*\|\s*URL:\s*([^|]+)\|\s*FINAL_DOMAIN:\s*([^|]+)\|\s*SEGMENTS:\s*(\d+)\s*\(m3u8=(\d+),\s*ts=(\d+)\)\s*\|\s*PLAYBACK_SECONDS:\s*([\d.]+)s\s*\|\s*STATUS:\s*(VERIFIED_40S|DECOY_WARNING|FAILED)/i
    );

    if (entryMatch) {
      entries.push({
        timestamp: entryMatch[1].trim(),
        linkIndex: parseInt(entryMatch[2], 10),
        url: entryMatch[3].trim(),
        finalDomain: entryMatch[4].trim(),
        segments: parseInt(entryMatch[5], 10),
        m3u8Count: parseInt(entryMatch[6], 10),
        tsCount: parseInt(entryMatch[7], 10),
        playbackSeconds: parseFloat(entryMatch[8]),
        status: entryMatch[9].toUpperCase() as 'VERIFIED_40S' | 'DECOY_WARNING' | 'FAILED',
      });
    }
  }

  const verifiedCount = entries.filter((e) => e.status === 'VERIFIED_40S').length;
  const decoyCount = entries.filter((e) => e.status === 'DECOY_WARNING').length;
  const failedCount = entries.filter((e) => e.status === 'FAILED').length;

  return {
    lastExecutionTimestamp,
    totalLinks: entries.length,
    verifiedCount,
    decoyCount,
    failedCount,
    entries,
  };
}
