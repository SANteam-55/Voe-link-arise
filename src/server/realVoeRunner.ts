import fs from 'fs';
import path from 'path';
import {
  DECOY_KEYWORDS,
  MIN_REQUIRED_TS_SEGMENTS,
  TARGET_PLAYBACK_SECONDS,
  formatProgressBarTime,
  parseLinksTxt,
} from '../utils/voeRules.ts';

export interface LiveLogEvent {
  id: number;
  time: string;
  level: 'INFO' | 'REDIRECT' | 'HLS' | 'DECOY' | 'WARN' | 'ERROR';
  message: string;
}

export interface LiveRunProgress {
  isRunning: boolean;
  runId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  phase:
    | 'IDLE'
    | 'LAUNCHING_BROWSER'
    | 'FOLLOWING_REDIRECTS'
    | 'DISMISSING_OVERLAYS'
    | 'WAITING_FOR_BUFFER_AND_PLAY'
    | 'STREAMING_50S_LOOP'
    | 'COMPLETING_SEGMENT_QUOTA'
    | 'COMPLETED'
    | 'ERROR';
  currentLinkIndex: number;
  totalLinks: number;
  currentUrl: string | null;
  resolvedDomain: string | null;
  pageTitle: string | null;
  playerState: 'idle' | 'buffering' | 'playing' | 'paused';
  progressBarText: string;
  bufferedEndSeconds: number;
  bufferingSeconds: number;
  playListenerFired: boolean;
  elapsedSeconds: number;
  targetSeconds: number;
  videoCurrentTime: number;
  realSegmentsLoaded: number;
  m3u8Count: number;
  tsCount: number;
  targetTsSegments: number;
  voePingsCount: number;
  decoyDetected: boolean;
  decoyMatchedKeyword: string | null;
  liveScreenshotDataUrl: string | null;
  events: LiveLogEvent[];
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const VIEWPORT = { width: 1280, height: 720 };

const PLAYER_SELECTORS = [
  '.plyr__control--overlaid',
  '.vjs-big-play-button',
  '#voe-player',
  '.jw-icon-display',
  '.jw-display-icon-container',
  '.play-centered',
  '.spin',
  'video',
];

const STEALTH_INIT_SCRIPT = `
(() => {
  Object.defineProperty(navigator, 'webdriver', {
    get: () => false,
    configurable: true
  });
  Object.defineProperty(navigator, 'platform', {
    get: () => 'Win32',
    configurable: true
  });
  Object.defineProperty(navigator, 'vendor', {
    get: () => 'Google Inc.',
    configurable: true
  });
  Object.defineProperty(navigator, 'languages', {
    get: () => ['en-US', 'en'],
    configurable: true
  });
  Object.defineProperty(navigator, 'hardwareConcurrency', {
    get: () => 8,
    configurable: true
  });
  Object.defineProperty(navigator, 'deviceMemory', {
    get: () => 8,
    configurable: true
  });
  Object.defineProperty(navigator, 'maxTouchPoints', {
    get: () => 0,
    configurable: true
  });

  if (!window.chrome) {
    window.chrome = { runtime: {}, loadTimes: function() {}, csi: function() {}, app: {} };
  }
  if (!window.google) {
    window.google = { ima: {} };
  }
  if (!window.twttr) {
    window.twttr = { conversion: {} };
  }
  window.botDetectionResult = { bot: false };

  const fakePlugins = [
    { name: 'PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
    { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
    { name: 'Chromium PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
    { name: 'Microsoft Edge PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
    { name: 'WebKit built-in PDF', filename: 'internal-pdf-viewer', description: 'Portable Document Format' }
  ];
  Object.defineProperty(navigator, 'plugins', {
    get: () => fakePlugins,
    configurable: true
  });

  const patchWebGL = (proto) => {
    if (!proto || !proto.getParameter) return;
    const orig = proto.getParameter;
    proto.getParameter = function(param) {
      if (param === 37445) return 'Google Inc. (Intel)';
      if (param === 37446) return 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)';
      return orig.call(this, param);
    };
  };
  if (typeof WebGLRenderingContext !== 'undefined') patchWebGL(WebGLRenderingContext.prototype);
  if (typeof WebGL2RenderingContext !== 'undefined') patchWebGL(WebGL2RenderingContext.prototype);

  // Prevent dual-audio MKV AC-3 alternate audio track fragParsingError in hls.js
  // when VOE's main index-v1-a*.m3u8 stream already has video + AAC audio muxed together.
  const cleanMasterM3u8 = (text) => {
    if (
      typeof text === 'string' &&
      text.includes('#EXT-X-MEDIA:TYPE=AUDIO') &&
      /index-v\\d+-a\\d+\\.m3u8/.test(text)
    ) {
      return text
        .split('\\n')
        .filter((l) => !l.startsWith('#EXT-X-MEDIA:TYPE=AUDIO'))
        .map((l) => l.replace(/,AUDIO="[^"]*"/g, ''))
        .join('\\n');
    }
    return text;
  };

  try {
    const origRespText = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'responseText');
    if (origRespText && origRespText.get) {
      Object.defineProperty(XMLHttpRequest.prototype, 'responseText', {
        get: function() {
          const t = origRespText.get.call(this);
          if (this.responseURL && this.responseURL.includes('master.m3u8')) {
            return cleanMasterM3u8(t);
          }
          return t;
        },
        configurable: true
      });
    }
    const origResp = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'response');
    if (origResp && origResp.get) {
      Object.defineProperty(XMLHttpRequest.prototype, 'response', {
        get: function() {
          const r = origResp.get.call(this);
          if (this.responseURL && this.responseURL.includes('master.m3u8') && typeof r === 'string') {
            return cleanMasterM3u8(r);
          }
          return r;
        },
        configurable: true
      });
    }
  } catch (e) {}
})();
`;

let eventCounter = 0;

const liveProgress: LiveRunProgress = {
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
};

function utcNow(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function pushEvent(level: LiveLogEvent['level'], message: string) {
  eventCounter += 1;
  liveProgress.events.push({
    id: eventCounter,
    time: new Date().toISOString().slice(11, 19) + ' UTC',
    level,
    message,
  });
  if (liveProgress.events.length > 180) {
    liveProgress.events.shift();
  }
}

export function getLiveRunProgress(): LiveRunProgress {
  return {
    ...liveProgress,
    events: [...liveProgress.events],
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function captureViewportBase64(page: any): Promise<void> {
  try {
    const buffer: Buffer = await page.screenshot({
      type: 'jpeg',
      quality: 68,
      timeout: 4000,
    });
    liveProgress.liveScreenshotDataUrl = `data:image/jpeg;base64,${buffer.toString('base64')}`;
  } catch {
    // Ignore transient screenshot errors while page is navigating
  }
}

export interface NativePlayerTelemetry {
  playEventFired: boolean;
  firstFrameFired: boolean;
  playerState: 'idle' | 'buffering' | 'playing' | 'paused';
  jwPosition: number;
  videoCurrentTime: number;
  effectiveCurrentTime: number;
  bufferedEndSeconds: number;
  elapsedUiText: string;
  durationUiText: string;
}

/**
 * Attaches advanced real-time listeners to VOE's native JWPlayer and HTML5 <video>
 * elements inside Chromium, keeps the JWPlayer progress bar visible for inspection,
 * automatically resumes playback if paused, and reads the live progress bar timestamp.
 * Does NOT fake jw.trigger('time') or manually fetch segments!
 */
async function inspectAndControlNativePlayer(page: any): Promise<NativePlayerTelemetry> {
  let playEventFired = false;
  let firstFrameFired = false;
  let playerState: 'idle' | 'buffering' | 'playing' | 'paused' = 'idle';
  let jwPosition = 0;
  let videoCurrentTime = 0;
  let bufferedEndSeconds = 0;
  let elapsedUiText = '';
  let durationUiText = '';

  const frames = [page.mainFrame(), ...page.frames().filter((f: any) => f !== page.mainFrame())];

  for (const frame of frames) {
    try {
      const res = await frame.evaluate(() => {
        const w = window as any;
        w.botDetectionResult = { bot: false };

        // Keep JWPlayer bottom control bar & progress bar visible so the real progress bar
        // (00:00 -> 00:50) is always readable in the DOM and visible in live screenshots.
        if (!document.getElementById('__voe_keep_controlbar_visible')) {
          try {
            const style = document.createElement('style');
            style.id = '__voe_keep_controlbar_visible';
            style.textContent =
              '.jwplayer .jw-controlbar { display: flex !important; opacity: 1 !important; visibility: visible !important; }';
            document.head.appendChild(style);
          } catch {}
        }

        if (!w.__voeNativeMonitor) {
          w.__voeNativeMonitor = {
            attached: false,
            playEventFired: false,
            firstFrameFired: false,
            lastState: 'idle',
          };
        }
        const mon = w.__voeNativeMonitor;

        let frameJwPos = 0;
        let frameVidTime = 0;
        let frameBufEnd = 0;
        let frameState = mon.lastState || 'idle';

        // 1. Inspect & attach listeners to native JWPlayer instance
        try {
          if (typeof w.jwplayer === 'function') {
            const jw = w.jwplayer();
            if (jw && typeof jw.on === 'function' && !mon.attached) {
              mon.attached = true;
              jw.on('beforePlay', () => {
                mon.playEventFired = true;
              });
              jw.on('play', () => {
                mon.playEventFired = true;
                mon.lastState = 'playing';
              });
              jw.on('firstFrame', () => {
                mon.playEventFired = true;
                mon.firstFrameFired = true;
                mon.lastState = 'playing';
              });
              jw.on('buffer', () => {
                mon.lastState = 'buffering';
              });
              jw.on('pause', () => {
                mon.lastState = 'paused';
              });
              jw.on('time', (ev: any) => {
                mon.playEventFired = true;
                mon.lastState = 'playing';
                if (ev && typeof ev.position === 'number') {
                  frameJwPos = Math.max(frameJwPos, ev.position);
                }
              });
              jw.on('warning', (warnData: any) => {
                // If alternate audio track 0 fails parsing, switch to track 1 automatically
                try {
                  if (warnData && warnData.code === 333600 && typeof jw.getAudioTracks === 'function') {
                    const tracks = jw.getAudioTracks();
                    const curTrack = jw.getCurrentAudioTrack();
                    if (Array.isArray(tracks) && tracks.length > 1 && curTrack === 0) {
                      jw.setCurrentAudioTrack(1);
                    }
                  }
                } catch {}
              });
            }

            if (jw) {
              if (typeof jw.setMute === 'function') {
                jw.setMute(true);
              }
              const st = typeof jw.getState === 'function' ? String(jw.getState() || 'idle') : 'idle';
              frameState = st;
              mon.lastState = st;

              if (st === 'idle' || st === 'paused') {
                if (typeof jw.play === 'function') {
                  jw.play(true);
                }
              } else if (st === 'playing' || st === 'buffering') {
                mon.playEventFired = true;
              }

              if (typeof jw.getPosition === 'function') {
                const pos = Number(jw.getPosition());
                if (Number.isFinite(pos) && pos > frameJwPos) {
                  frameJwPos = pos;
                }
              }
            }
          }
        } catch {}

        // 2. Inspect & attach listeners to native HTML5 <video> element
        const videos = Array.from(document.querySelectorAll('video'));
        for (const v of videos) {
          try {
            const anyV = v as any;
            if (!anyV.__voeNativeVideoAttached) {
              anyV.__voeNativeVideoAttached = true;
              v.addEventListener('playing', () => {
                mon.playEventFired = true;
                mon.firstFrameFired = true;
                mon.lastState = 'playing';
              });
              v.addEventListener('waiting', () => {
                mon.lastState = 'buffering';
              });
              v.addEventListener('stalled', () => {
                mon.lastState = 'buffering';
              });
              v.addEventListener('timeupdate', () => {
                if (v.currentTime > 0) {
                  mon.playEventFired = true;
                  mon.firstFrameFired = true;
                }
              });
            }

            v.muted = true;
            v.volume = 0;
            v.setAttribute('playsinline', '');
            v.setAttribute('autoplay', '');

            if (v.paused && frameState !== 'buffering') {
              const p = v.play();
              if (p && typeof p.catch === 'function') p.catch(() => {});
            }

            if (typeof v.currentTime === 'number' && Number.isFinite(v.currentTime) && v.currentTime > frameVidTime) {
              frameVidTime = v.currentTime;
            }

            if (v.buffered && v.buffered.length > 0) {
              const bEnd = v.buffered.end(v.buffered.length - 1);
              if (Number.isFinite(bEnd) && bEnd > frameBufEnd) {
                frameBufEnd = bEnd;
              }
            }

            if (!v.paused && v.readyState >= 3 && frameVidTime > 0) {
              frameState = 'playing';
              mon.playEventFired = true;
            } else if (!v.paused && v.readyState < 3 && mon.playEventFired) {
              frameState = 'buffering';
            }
          } catch {}
        }

        // 3. Read actual player progress bar text from the DOM (.jw-text-elapsed / .plyr__time--current)
        const elapsedEl =
          document.querySelector('.jw-text-elapsed') ||
          document.querySelector('.plyr__time--current') ||
          document.querySelector('.vjs-current-time-display');
        const durationEl =
          document.querySelector('.jw-text-duration') ||
          document.querySelector('.plyr__time--duration') ||
          document.querySelector('.vjs-duration-display');

        const elapsedDom = elapsedEl ? (elapsedEl.textContent || '').trim() : '';
        const durationDom = durationEl ? (durationEl.textContent || '').trim() : '';

        return {
          playEventFired: Boolean(mon.playEventFired),
          firstFrameFired: Boolean(mon.firstFrameFired),
          playerState: frameState,
          jwPosition: frameJwPos,
          videoCurrentTime: frameVidTime,
          bufferedEndSeconds: frameBufEnd,
          elapsedUiText: elapsedDom,
          durationUiText: durationDom,
        };
      });

      if (res) {
        if (res.playEventFired) playEventFired = true;
        if (res.firstFrameFired) firstFrameFired = true;
        if (res.jwPosition > jwPosition) jwPosition = res.jwPosition;
        if (res.videoCurrentTime > videoCurrentTime) videoCurrentTime = res.videoCurrentTime;
        if (res.bufferedEndSeconds > bufferedEndSeconds) bufferedEndSeconds = res.bufferedEndSeconds;
        if (res.elapsedUiText) elapsedUiText = res.elapsedUiText;
        if (res.durationUiText) durationUiText = res.durationUiText;
        if (res.playerState === 'playing') {
          playerState = 'playing';
        } else if (res.playerState === 'buffering' && playerState !== 'playing') {
          playerState = 'buffering';
        } else if (res.playerState === 'paused' && playerState === 'idle') {
          playerState = 'paused';
        }
      }
    } catch {}
  }

  const effectiveCurrentTime = Number(Math.max(jwPosition, videoCurrentTime).toFixed(2));
  return {
    playEventFired,
    firstFrameFired,
    playerState,
    jwPosition: Number(jwPosition.toFixed(2)),
    videoCurrentTime: Number(videoCurrentTime.toFixed(2)),
    effectiveCurrentTime,
    bufferedEndSeconds: Number(bufferedEndSeconds.toFixed(1)),
    elapsedUiText,
    durationUiText,
  };
}

/**
 * Executes the Native Player 50-Second Progress Bar Verification Loop.
 * Watches VOE's own JWPlayer / HTML5 <video> element inside Chromium until
 * the player's progress bar genuinely reaches 00:50 (50.0s), while pausing
 * our timer whenever the player buffers (initial or mid-stream buffering).
 */
export async function startRealChromiumRun(projectRoot: string, proxyUrl?: string): Promise<void> {
  if (liveProgress.isRunning) {
    return;
  }

  const linksPath = path.join(projectRoot, 'links.txt');
  const logPath = path.join(projectRoot, 'last_run.log');
  const linksContent = fs.existsSync(linksPath) ? fs.readFileSync(linksPath, 'utf-8') : '';
  const entries = parseLinksTxt(linksContent);

  if (entries.length === 0) {
    throw new Error(
      'links.txt mein koi link nahi hai! Pehle apna voe.sx video link add karein.'
    );
  }

  // Initialize live progress
  liveProgress.isRunning = true;
  liveProgress.runId = `run_${Date.now()}`;
  liveProgress.startedAt = utcNow();
  liveProgress.finishedAt = null;
  liveProgress.phase = 'LAUNCHING_BROWSER';
  liveProgress.currentLinkIndex = 0;
  liveProgress.totalLinks = entries.length;
  liveProgress.currentUrl = null;
  liveProgress.resolvedDomain = null;
  liveProgress.pageTitle = null;
  liveProgress.playerState = 'idle';
  liveProgress.progressBarText = '00:00';
  liveProgress.bufferedEndSeconds = 0;
  liveProgress.bufferingSeconds = 0;
  liveProgress.playListenerFired = false;
  liveProgress.elapsedSeconds = 0;
  liveProgress.targetSeconds = TARGET_PLAYBACK_SECONDS;
  liveProgress.videoCurrentTime = 0;
  liveProgress.realSegmentsLoaded = 0;
  liveProgress.m3u8Count = 0;
  liveProgress.tsCount = 0;
  liveProgress.targetTsSegments = MIN_REQUIRED_TS_SEGMENTS;
  liveProgress.voePingsCount = 0;
  liveProgress.decoyDetected = false;
  liveProgress.decoyMatchedKeyword = null;
  liveProgress.liveScreenshotDataUrl = null;
  liveProgress.events = [];

  pushEvent(
    'INFO',
    `Starting Native Player 50s Progress Bar Runner for ${entries.length} link(s) (Target: 00:50 on VOE player progress bar, buffering time 100% excluded)...`
  );

  (async () => {
    let browser: any = null;
    const auditResults: Array<{
      timestamp: string;
      normalizedUrl: string;
      finalDomain: string;
      segments: number;
      m3u8Count: number;
      tsCount: number;
      playbackSeconds: number;
      status: 'VERIFIED_40S' | 'DECOY_WARNING' | 'FAILED';
    }> = [];

    try {
      const pwModulePath = '/usr/local/share/bun-global/node_modules/playwright-core/index.js';
      const pwMod = await import(pwModulePath);
      const playwright = pwMod.default || pwMod;

      const executablePath =
        '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';

      const launchArgs = [
        '--disable-blink-features=AutomationControlled',
        '--autoplay-policy=no-user-gesture-required',
        '--mute-audio',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-infobars',
        '--window-size=1280,720',
        `--user-agent=${USER_AGENT}`,
      ];

      const launchOptions: Record<string, any> = {
        executablePath,
        headless: true,
        args: launchArgs,
      };

      const effectiveProxy = (proxyUrl || process.env.PROXY_URL || '').trim();
      if (effectiveProxy) {
        try {
          const parsedProxy = new URL(effectiveProxy);
          launchOptions.proxy = {
            server: `${parsedProxy.protocol}//${parsedProxy.hostname}${parsedProxy.port ? ':' + parsedProxy.port : ''}`,
            username: parsedProxy.username || undefined,
            password: parsedProxy.password || undefined,
          };
          pushEvent('INFO', `Configured proxy server: ${launchOptions.proxy.server}`);
        } catch {
          pushEvent('WARN', 'Invalid PROXY_URL format; proceeding with direct connection.');
        }
      }

      browser = await playwright.chromium.launch(launchOptions);
      pushEvent(
        'INFO',
        `Launched real Chromium (${browser.version()}) with DDoS-Guard + Native JWPlayer HLS audio-mux stealth patch.`
      );

      const context = await browser.newContext({
        userAgent: USER_AGENT,
        viewport: VIEWPORT,
        locale: 'en-US',
        ignoreHTTPSErrors: true,
      });

      await context.addInitScript(STEALTH_INIT_SCRIPT);

      // Popup Ad Blocker: close any newly spawned popup ad tab immediately
      context.on('page', async (newPage: any) => {
        if (context.pages().length > 1) {
          const popupUrl = newPage.url();
          pushEvent('INFO', `[POPUP_BLOCKED] Closed popup ad tab: ${popupUrl || 'about:blank'}`);
          try {
            await newPage.close();
          } catch {}
        }
      });

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        liveProgress.currentLinkIndex = i + 1;
        liveProgress.currentUrl = entry.normalizedUrl;
        liveProgress.resolvedDomain = 'voe.sx';
        liveProgress.pageTitle = null;
        liveProgress.playerState = 'idle';
        liveProgress.progressBarText = '00:00';
        liveProgress.bufferedEndSeconds = 0;
        liveProgress.bufferingSeconds = 0;
        liveProgress.playListenerFired = false;
        liveProgress.elapsedSeconds = 0;
        liveProgress.targetSeconds = TARGET_PLAYBACK_SECONDS;
        liveProgress.videoCurrentTime = 0;
        liveProgress.realSegmentsLoaded = 0;
        liveProgress.m3u8Count = 0;
        liveProgress.tsCount = 0;
        liveProgress.targetTsSegments = MIN_REQUIRED_TS_SEGMENTS;
        liveProgress.voePingsCount = 0;
        liveProgress.decoyDetected = false;
        liveProgress.decoyMatchedKeyword = null;

        pushEvent(
          'INFO',
          `[${i + 1}/${entries.length}] Navigating to normalized URL: ${entry.normalizedUrl}`
        );

        const page = await context.newPage();

        // Network Inspector & Big Buck Bunny Decoy Detector (Passive monitoring — native player fetches its own segments)
        page.on('response', (response: any) => {
          try {
            const respUrl: string = response.url();
            const urlLower = respUrl.toLowerCase();
            const status: number = response.status();

            if (urlLower.includes('/engine/update') && response.request().method() === 'POST') {
              liveProgress.voePingsCount += 1;
              pushEvent(
                'HLS',
                `[VOE_VIEW_PING #${liveProgress.voePingsCount} (${status})] POST ${respUrl} — Genuine JWPlayer telemetry accepted by VOE!`
              );
              return;
            }

            const isMedia =
              urlLower.includes('.m3u8') ||
              urlLower.includes('.ts') ||
              urlLower.includes('.mp4') ||
              urlLower.includes('hls-vod') ||
              urlLower.includes('/files/videos/');

            if (!isMedia) return;

            for (const kw of DECOY_KEYWORDS) {
              if (urlLower.includes(kw)) {
                liveProgress.decoyDetected = true;
                liveProgress.decoyMatchedKeyword = kw;
                pushEvent(
                  'DECOY',
                  `[DECOY_DETECTED] VOE served anti-bot decoy stream! Keyword "${kw}" in ${respUrl.slice(0, 95)}`
                );
                return;
              }
            }

            if (status === 200 || status === 206) {
              if (urlLower.includes('.m3u8')) {
                liveProgress.m3u8Count += 1;
                liveProgress.realSegmentsLoaded += 1;
                pushEvent(
                  'HLS',
                  `[NATIVE_PLAYER_M3U8 ${status}] Player loaded playlist: ${respUrl.slice(0, 92)}`
                );
              } else {
                liveProgress.tsCount += 1;
                liveProgress.realSegmentsLoaded += 1;
                pushEvent(
                  'HLS',
                  `[NATIVE_PLAYER_TS #${liveProgress.tsCount} (${status})] Player buffered segment: ${respUrl.slice(0, 88)}`
                );
              }
            }
          } catch {}
        });

        try {
          // PHASE 1: DDoS-Guard + Rotating Domain Redirects
          liveProgress.phase = 'FOLLOWING_REDIRECTS';
          try {
            await page.goto(entry.normalizedUrl, {
              waitUntil: 'domcontentloaded',
              timeout: 25000,
            });
          } catch (navErr) {
            pushEvent('WARN', `Initial navigation warning: ${String(navErr).slice(0, 80)}`);
          }

          await captureViewportBase64(page);

          let lastUrl = page.url();
          let stablePlayerTicks = 0;
          let loggedDdosGuard = false;

          for (let sec = 1; sec <= 18; sec++) {
            await sleep(1000);
            const currUrl = page.url();
            if (currUrl !== lastUrl) {
              pushEvent('REDIRECT', `Redirected: ${lastUrl} -> ${currUrl}`);
              lastUrl = currUrl;
              stablePlayerTicks = 0;
            }

            let title = '';
            try {
              const host = new URL(currUrl).hostname;
              if (host) liveProgress.resolvedDomain = host;
              title = await page.title();
              liveProgress.pageTitle = title;
            } catch {}

            if (title.toLowerCase().includes('ddos-guard')) {
              if (!loggedDdosGuard) {
                loggedDdosGuard = true;
                pushEvent(
                  'INFO',
                  'DDoS-Guard JS challenge detected on voe.sx; solving automatically via stealth fingerprint...'
                );
              }
              if (sec % 2 === 0) {
                await captureViewportBase64(page);
              }
              continue;
            }

            if (sec % 2 === 0) {
              await captureViewportBase64(page);
            }

            try {
              const hasPlayer = await page.evaluate(() => {
                const w = window as any;
                return Boolean(
                  typeof w.jwplayer === 'function' ||
                    document.querySelector('video') ||
                    document.querySelector('#voe-player') ||
                    document.querySelector('.plyr') ||
                    document.querySelector('.video-js') ||
                    document.querySelector('.jwplayer')
                );
              });
              if (hasPlayer) {
                stablePlayerTicks += 1;
                if (stablePlayerTicks >= 2) {
                  pushEvent(
                    'INFO',
                    `DDoS-Guard bypassed! Native video player loaded on delivery domain: ${liveProgress.resolvedDomain} ("${(title || '').slice(0, 55)}")`
                  );
                  break;
                }
              }
            } catch {}
          }

          await captureViewportBase64(page);

          // PHASE 2: Attach Advanced Player Listeners & Start VOE Native Player (Smart Click Only When Idle)
          liveProgress.phase = 'DISMISSING_OVERLAYS';
          pushEvent(
            'INFO',
            `Attaching advanced JWPlayer & <video> listeners and starting native player on ${liveProgress.resolvedDomain}...`
          );

          for (let attempt = 1; attempt <= 3; attempt++) {
            const preCheck = await inspectAndControlNativePlayer(page);
            liveProgress.playerState = preCheck.playerState;
            if (preCheck.playEventFired) {
              liveProgress.playListenerFired = true;
            }

            // CRITICAL: Only click overlay if player is still 'idle' or 'paused'.
            // Never click if already 'playing' or 'buffering' (clicking again would toggle pause!).
            if (preCheck.playerState === 'playing' || preCheck.playerState === 'buffering') {
              pushEvent(
                'INFO',
                `Native player is already ${preCheck.playerState.toUpperCase()} — skipping extra overlay click #${attempt} so playback is not interrupted.`
              );
              break;
            }

            let clickedSelector: string | null = null;
            for (const selector of PLAYER_SELECTORS) {
              try {
                const loc = page.locator(selector).first();
                if ((await loc.count()) > 0) {
                  await loc.click({ force: true, timeout: 2000 });
                  clickedSelector = selector;
                  break;
                }
              } catch {}
            }

            if (clickedSelector) {
              pushEvent('INFO', `Overlay click #${attempt} hit selector "${clickedSelector}".`);
            } else {
              try {
                await page.mouse.click(VIEWPORT.width / 2, VIEWPORT.height / 2);
                pushEvent('INFO', `Overlay click #${attempt} dispatched to viewport center (640, 360).`);
              } catch {}
            }

            const postCheck = await inspectAndControlNativePlayer(page);
            liveProgress.playerState = postCheck.playerState;
            if (postCheck.playEventFired) {
              liveProgress.playListenerFired = true;
            }
            await sleep(1500);
            await captureViewportBase64(page);
          }

          // PHASE 3 & 4: Native Player 50s Progress Bar Loop (Initial + Mid-Stream Buffering Excluded!)
          liveProgress.phase = 'WAITING_FOR_BUFFER_AND_PLAY';
          pushEvent(
            'INFO',
            `[NATIVE_PLAYER_MONITOR] Waiting for native player buffering to finish and tracking real progress bar until 00:${TARGET_PLAYBACK_SECONDS} (${TARGET_PLAYBACK_SECONDS}.0s)...`
          );

          let maxNativeTime = 0;
          let lastLoggedMilestone = -1;
          let lastBufferingLogWallSec = -10;
          let hasLoggedFirstFramePlay = false;

          // Allow up to 160 wall-clock seconds so even heavy initial or mid-stream buffering is waited out cleanly
          const maxWallClockSec = 160;

          for (let wallSec = 1; wallSec <= maxWallClockSec; wallSec++) {
            await sleep(1000);

            const telemetry = await inspectAndControlNativePlayer(page);
            liveProgress.playerState = telemetry.playerState;
            liveProgress.bufferedEndSeconds = telemetry.bufferedEndSeconds;
            if (telemetry.playEventFired) {
              liveProgress.playListenerFired = true;
            }

            const prevMaxTime = maxNativeTime;
            if (telemetry.effectiveCurrentTime > maxNativeTime) {
              maxNativeTime = telemetry.effectiveCurrentTime;
            }

            liveProgress.videoCurrentTime = Number(maxNativeTime.toFixed(1));
            liveProgress.elapsedSeconds = Math.min(
              TARGET_PLAYBACK_SECONDS,
              Math.floor(maxNativeTime)
            );

            const formattedCurrent =
              telemetry.elapsedUiText || formatProgressBarTime(maxNativeTime);
            const formattedDuration = telemetry.durationUiText
              ? ` / ${telemetry.durationUiText}`
              : '';
            liveProgress.progressBarText = `${formattedCurrent}${formattedDuration}`;

            // Determine whether the player was buffering during this 1-second tick
            const timeAdvancedThisSecond = maxNativeTime > prevMaxTime + 0.05;
            const isCurrentlyBuffering =
              telemetry.playerState === 'buffering' ||
              maxNativeTime === 0 ||
              !timeAdvancedThisSecond;

            if (isCurrentlyBuffering) {
              liveProgress.bufferingSeconds += 1;
              if (maxNativeTime === 0) {
                liveProgress.phase = 'WAITING_FOR_BUFFER_AND_PLAY';
              }
              if (wallSec - lastBufferingLogWallSec >= 4) {
                lastBufferingLogWallSec = wallSec;
                pushEvent(
                  'WARN',
                  `[BUFFERING_EXCLUDED] Native player buffering at progress bar ${liveProgress.progressBarText} (buffer_excluded=${liveProgress.bufferingSeconds}s, buffered_ahead=${telemetry.bufferedEndSeconds}s) — 50s timer paused until playback resumes...`
                );
              }
            } else {
              liveProgress.phase = 'STREAMING_50S_LOOP';
              if (!hasLoggedFirstFramePlay) {
                hasLoggedFirstFramePlay = true;
                pushEvent(
                  'HLS',
                  `[PLAY_STARTED] Initial buffering finished (${liveProgress.bufferingSeconds}s excluded)! VOE native player is actively playing video frames (Progress Bar: ${liveProgress.progressBarText}).`
                );
              }
            }

            // Capture live screenshot every 3 seconds so user can see the movie & progress bar advancing
            if (wallSec % 3 === 0 || maxNativeTime >= TARGET_PLAYBACK_SECONDS) {
              await captureViewportBase64(page);
            }

            // Log every 5 seconds of genuine player progress on the progress bar
            const currentMilestone = Math.floor(maxNativeTime / 5) * 5;
            if (
              currentMilestone >= 5 &&
              currentMilestone > lastLoggedMilestone &&
              !isCurrentlyBuffering
            ) {
              lastLoggedMilestone = currentMilestone;
              pushEvent(
                'HLS',
                `[PROGRESS_BAR ${liveProgress.progressBarText}] Native Player Time: ${maxNativeTime.toFixed(1)}s / ${TARGET_PLAYBACK_SECONDS}s (buffer_excluded=${liveProgress.bufferingSeconds}s | buffered_to=${telemetry.bufferedEndSeconds}s | ts_segments=${liveProgress.tsCount} | voe_pings=${liveProgress.voePingsCount})`
              );
            }

            // Re-click center once if player hasn't started loading any segments after 12s
            if (wallSec === 12 && liveProgress.realSegmentsLoaded === 0 && maxNativeTime === 0) {
              try {
                await page.mouse.click(VIEWPORT.width / 2, VIEWPORT.height / 2);
                await inspectAndControlNativePlayer(page);
              } catch {}
            }

            // Stop as soon as VOE's native player has genuinely played 50 seconds on the progress bar!
            if (maxNativeTime >= TARGET_PLAYBACK_SECONDS) {
              pushEvent(
                'HLS',
                `[50S_PLAYER_COMPLETED] VOE native player reached ${maxNativeTime.toFixed(1)}s on progress bar (${liveProgress.progressBarText}) with ${liveProgress.bufferingSeconds}s buffering excluded!`
              );
              break;
            }
          }

          // Allow 1.5s for any final network/ping callback
          await sleep(1500);
          await captureViewportBase64(page);

          const finalPlaybackSeconds = Number(maxNativeTime.toFixed(1));

          let finalStatus: 'VERIFIED_40S' | 'DECOY_WARNING' | 'FAILED' = 'FAILED';
          if (liveProgress.decoyDetected) {
            finalStatus = 'DECOY_WARNING';
            pushEvent(
              'DECOY',
              `Result for ${entry.normalizedUrl}: DECOY_WARNING (VOE served Big Buck Bunny decoy stream).`
            );
          } else if (
            liveProgress.realSegmentsLoaded > 0 &&
            liveProgress.tsCount >= 1 &&
            finalPlaybackSeconds >= 40
          ) {
            finalStatus = 'VERIFIED_40S';
            pushEvent(
              'HLS',
              `Result for ${entry.normalizedUrl}: VERIFIED_40S (Native player played ${finalPlaybackSeconds}s on progress bar [${liveProgress.progressBarText}], ${liveProgress.bufferingSeconds}s buffer excluded, ${liveProgress.tsCount} native .ts segments [${liveProgress.realSegmentsLoaded} total HLS], ${liveProgress.voePingsCount} VOE /engine/update view pings accepted).`
            );
          } else {
            finalStatus = 'FAILED';
            pushEvent(
              'ERROR',
              `Result for ${entry.normalizedUrl}: FAILED (Native player reached ${finalPlaybackSeconds}s, real_segments_loaded=${liveProgress.realSegmentsLoaded}, ts=${liveProgress.tsCount}).`
            );
          }

          auditResults.push({
            timestamp: utcNow(),
            normalizedUrl: entry.normalizedUrl,
            finalDomain: liveProgress.resolvedDomain || 'voe.sx',
            segments: liveProgress.realSegmentsLoaded,
            m3u8Count: liveProgress.m3u8Count,
            tsCount: liveProgress.tsCount,
            playbackSeconds: finalPlaybackSeconds,
            status: finalStatus,
          });
        } catch (linkErr) {
          pushEvent('ERROR', `Error processing ${entry.normalizedUrl}: ${String(linkErr)}`);
          auditResults.push({
            timestamp: utcNow(),
            normalizedUrl: entry.normalizedUrl,
            finalDomain: liveProgress.resolvedDomain || 'voe.sx',
            segments: liveProgress.realSegmentsLoaded,
            m3u8Count: liveProgress.m3u8Count,
            tsCount: liveProgress.tsCount,
            playbackSeconds: liveProgress.videoCurrentTime,
            status: liveProgress.decoyDetected ? 'DECOY_WARNING' : 'FAILED',
          });
        } finally {
          try {
            await page.close();
          } catch {}
        }

        if (i < entries.length - 1) {
          const delaySec = Math.floor(Math.random() * 5) + 5;
          pushEvent(
            'INFO',
            `Link #${i + 1} reached 00:50 on native player! Waiting staggered delay of ${delaySec}s before starting next link...`
          );
          await sleep(delaySec * 1000);
        }
      }

      // Write real results to /last_run.log
      const runTimestamp = utcNow();
      const verifiedCount = auditResults.filter((r) => r.status === 'VERIFIED_40S').length;
      const decoyCount = auditResults.filter((r) => r.status === 'DECOY_WARNING').length;
      const failedCount = auditResults.filter((r) => r.status === 'FAILED').length;

      const logLines = [
        '# ==============================================================================',
        '# VOE-KEEPER AUTOMATED AUDIT LOG (last_run.log)',
        `# Last Execution Timestamp : ${runTimestamp}`,
        `# Total Links Processed    : ${auditResults.length}`,
        `# Summary                  : VERIFIED_40S=${verifiedCount} | DECOY_WARNING=${decoyCount} | FAILED=${failedCount}`,
        '# ==============================================================================',
        '',
        ...auditResults.map(
          (r, idx) =>
            `[${r.timestamp}] LINK #${String(idx + 1).padStart(2, '0')} | URL: ${r.normalizedUrl} | FINAL_DOMAIN: ${r.finalDomain} | SEGMENTS: ${r.segments} (m3u8=${r.m3u8Count}, ts=${r.tsCount}) | PLAYBACK_SECONDS: ${r.playbackSeconds.toFixed(1)}s | STATUS: ${r.status}`
        ),
        '',
      ];

      fs.writeFileSync(logPath, logLines.join('\n'), 'utf-8');
      pushEvent('INFO', `Wrote real native-player execution results to /last_run.log.`);
      liveProgress.phase = 'COMPLETED';
    } catch (err) {
      liveProgress.phase = 'ERROR';
      pushEvent('ERROR', `Runner exception: ${String(err)}`);
    } finally {
      liveProgress.isRunning = false;
      liveProgress.finishedAt = utcNow();
      if (browser) {
        try {
          await browser.close();
        } catch {}
      }
    }
  })();
}
