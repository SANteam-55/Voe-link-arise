import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVoeUrl,
  parseLinksTxt,
  inspectNetworkUrl,
  evaluatePlaybackGate,
  parseLastRunLog,
  calculateExpectedTsSegments,
  checkSmartPlaybackAndSegmentQuota,
  formatProgressBarTime,
  extractBulkVoeUrls,
} from './voeRules';

test('normalizeVoeUrl converts standard voe.sx/{id} links into /e/{id} embed format', () => {
  assert.equal(normalizeVoeUrl('https://voe.sx/abc123xyz'), 'https://voe.sx/e/abc123xyz');
  assert.equal(normalizeVoeUrl('https://voe.sx/e/x7k9m2p4q8w1'), 'https://voe.sx/e/x7k9m2p4q8w1');
  assert.equal(normalizeVoeUrl('voe.sx/v3n8r5t2y6u9.html # my movie'), 'https://voe.sx/e/v3n8r5t2y6u9');
  assert.equal(normalizeVoeUrl('# comment line'), null);
  assert.equal(normalizeVoeUrl('   '), null);
});

test('extractBulkVoeUrls parses multiple multi-line voe.sx links and deduplicates them', () => {
  const bulkInput = `
https://voe.sx/109moqjmxfga
https://voe.sx/q9p7sghyyluz
https://voe.sx/4m3c77kadafu
https://voe.sx/e/109moqjmxfga
`;
  const extracted = extractBulkVoeUrls(bulkInput);
  assert.equal(extracted.length, 3);
  assert.equal(extracted[0].normalizedUrl, 'https://voe.sx/e/109moqjmxfga');
  assert.equal(extracted[1].normalizedUrl, 'https://voe.sx/e/q9p7sghyyluz');
  assert.equal(extracted[2].normalizedUrl, 'https://voe.sx/e/4m3c77kadafu');
});

test('parseLinksTxt ignores comments and blank lines and deduplicates links', () => {
  const sampleTxt = `
# Sample comment
https://voe.sx/v3n8r5t2y6u9

https://voe.sx/e/v3n8r5t2y6u9
https://voe.sx/j4h7g2f9d1s6
`;
  const parsed = parseLinksTxt(sampleTxt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].normalizedUrl, 'https://voe.sx/e/v3n8r5t2y6u9');
  assert.equal(parsed[0].wasNormalized, true);
  assert.equal(parsed[1].normalizedUrl, 'https://voe.sx/e/j4h7g2f9d1s6');
});

test('inspectNetworkUrl flags Big Buck Bunny decoy URLs and verifies real hls-vod segments', () => {
  const decoyRes = inspectNetworkUrl(
    'https://cdn.voe-network.to/test-videos/big_buck_bunny_720p.mp4.m3u8',
    200
  );
  assert.equal(decoyRes.verdict, 'DECOY_DETECTED');
  assert.equal(decoyRes.matchedKeyword, 'big_buck_bunny');

  const realHlsRes = inspectNetworkUrl(
    'https://delivery-node-04.vtbe.to/engine/hls-vod-02/videos/x7k9m2p4q8w1/seg-4.ts',
    206
  );
  assert.equal(realHlsRes.verdict, 'REAL_HLS_VERIFIED');
  assert.equal(realHlsRes.segmentType, 'ts');
});

test('evaluatePlaybackGate enforces 35s+ threshold, real segments > 0, and zero decoy', () => {
  assert.equal(evaluatePlaybackGate(50.0, 50, 6, false), 'VERIFIED_40S');
  assert.equal(evaluatePlaybackGate(50.0, 50, 6, true), 'DECOY_WARNING');
  assert.equal(evaluatePlaybackGate(12.0, 15, 3, false), 'FAILED');
  assert.equal(evaluatePlaybackGate(50.0, 50, 0, false), 'FAILED');
});

test('checkSmartPlaybackAndSegmentQuota enforces 50s native player progress bar (00:50) and segment quota', () => {
  assert.equal(formatProgressBarTime(0), '00:00');
  assert.equal(formatProgressBarTime(35.3), '00:35');
  assert.equal(formatProgressBarTime(50.2), '00:50');
  assert.equal(calculateExpectedTsSegments(50, 10), 5);

  // If player progress bar is only at 28s -> not ready for next link
  const stillPlaying = checkSmartPlaybackAndSegmentQuota(28.4, 3, false, 50, 5);
  assert.equal(stillPlaying.timerCompleted, false);
  assert.equal(stillPlaying.readyForNextLink, false);

  // Once native player reaches 50.1s (00:50) and >=5 segments loaded -> ready for next link
  const completed = checkSmartPlaybackAndSegmentQuota(50.1, 5, false, 50, 5);
  assert.equal(completed.timerCompleted, true);
  assert.equal(completed.segmentsCompleted, true);
  assert.equal(completed.readyForNextLink, true);
  assert.equal(completed.missingTsSegments, 0);
});

test('parseLastRunLog extracts summary counts and per-link audit entries', () => {
  const sampleLog = `# ==============================================================================
# VOE-KEEPER AUTOMATED AUDIT LOG (last_run.log)
# Last Execution Timestamp : 2026-11-04 06:00:12 UTC
# ==============================================================================

[2026-11-04 06:01:04 UTC] LINK #01 | URL: https://voe.sx/e/x7k9m2p4q8w1 | FINAL_DOMAIN: vtbe.to | SEGMENTS: 16 (m3u8=3, ts=13) | PLAYBACK_SECONDS: 50.0s | STATUS: VERIFIED_40S
[2026-11-04 06:02:01 UTC] LINK #02 | URL: https://voe.sx/e/v3n8r5t2y6u9 | FINAL_DOMAIN: vtbe.to | SEGMENTS: 3 (m3u8=1, ts=2) | PLAYBACK_SECONDS: 40.0s | STATUS: DECOY_WARNING
`;
  const parsed = parseLastRunLog(sampleLog);
  assert.equal(parsed.lastExecutionTimestamp, '2026-11-04 06:00:12 UTC');
  assert.equal(parsed.totalLinks, 2);
  assert.equal(parsed.verifiedCount, 1);
  assert.equal(parsed.decoyCount, 1);
  assert.equal(parsed.entries[0].finalDomain, 'vtbe.to');
});
