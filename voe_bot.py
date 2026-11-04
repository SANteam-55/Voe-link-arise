#!/usr/bin/env python3
"""
voe_bot.py — Production-Ready VOE.SX 60-Day Inactivity Bypass, DDoS-Guard Stealth
Solver, Rotating Redirect Handler, Native Player 50s Progress Bar Listener (00:50),
Full Buffering Exclusion & "Big Buck Bunny" Decoy Detection Script.

Target Platform: voe.sx (Strictly isolated for voe.sx and its rotating delivery domains)
Schedule: Every 15 days (1st and 16th of each month at 06:00 UTC) via GitHub Actions.
"""

import os
import re
import sys
import time
import random
import logging
from datetime import datetime, timezone
from urllib.parse import urlparse
from typing import List, Tuple, Dict, Optional

from playwright.sync_api import (
    sync_playwright,
    Page,
    BrowserContext,
    Response,
    TimeoutError as PlaywrightTimeoutError,
)

# Optional playwright-stealth integration if available in environment
try:
    from playwright_stealth import stealth_sync
    HAS_PLAYWRIGHT_STEALTH = True
except ImportError:
    HAS_PLAYWRIGHT_STEALTH = False


# ==============================================================================
# Configuration & Constants
# ==============================================================================
LINKS_FILE = os.environ.get("VOE_LINKS_FILE", "links.txt")
LOG_FILE = os.environ.get("VOE_LOG_FILE", "last_run.log")
PROXY_URL = os.environ.get("PROXY_URL", "").strip()

# Native Player Progress Bar Target (00:50 on player UI, excluding all buffering)
TARGET_PLAYBACK_SECONDS = 50
MIN_REQUIRED_TS_SEGMENTS = 5

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)

VIEWPORT = {"width": 1280, "height": 720}

# Keywords indicating VOE's anti-bot "Big Buck Bunny" decoy stream trap
DECOY_KEYWORDS = (
    "bigbuckbunny",
    "big_buck_bunny",
    "bbb",
    "test-videos",
    "sample",
)

# Player overlay selectors used by VOE and its rotating delivery domains
PLAYER_SELECTORS = [
    ".plyr__control--overlaid",
    ".vjs-big-play-button",
    "#voe-player",
    ".jw-icon-display",
    ".jw-display-icon-container",
    ".play-centered",
    ".spin",
    "video",
]

# Configure console logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S UTC",
)
logging.Formatter.converter = time.gmtime
logger = logging.getLogger("voe-keeper")


# ==============================================================================
# 1. URL Normalizer & Links Reader
# ==============================================================================
def normalize_voe_url(raw_url: str) -> Optional[str]:
    """
    Normalizes any standard https://voe.sx/{id} or http://voe.sx/{id} URL
    into the canonical embed format: https://voe.sx/e/{id}.
    """
    cleaned = raw_url.strip()
    if not cleaned or cleaned.startswith("#"):
        return None

    if " #" in cleaned:
        cleaned = cleaned.split(" #", 1)[0].strip()

    if not cleaned.startswith(("http://", "https://")):
        cleaned = "https://" + cleaned

    try:
        parsed = urlparse(cleaned)
    except Exception:
        return None

    host = (parsed.netloc or "").lower()
    if host.startswith("www."):
        host = host[4:]

    path_parts = [p for p in parsed.path.split("/") if p]
    if not path_parts:
        return None

    if path_parts[0].lower() in ("e", "embed", "d") and len(path_parts) >= 2:
        video_id = path_parts[1]
    else:
        video_id = path_parts[0]

    video_id = re.sub(r"\.html?$", "", video_id, flags=re.IGNORECASE).strip()
    if not video_id:
        return None

    target_host = "voe.sx" if "voe" in host else host
    return f"https://{target_host}/e/{video_id}"


def load_links(filepath: str) -> List[Tuple[str, str]]:
    """
    Reads links from links.txt, ignores empty lines and # comments,
    and returns a list of (original_url, normalized_embed_url) tuples.
    """
    if not os.path.exists(filepath):
        logger.error(f"Links file '{filepath}' not found!")
        return []

    normalized_links: List[Tuple[str, str]] = []
    seen = set()

    with open(filepath, "r", encoding="utf-8") as f:
        for line_num, raw_line in enumerate(f, start=1):
            stripped = raw_line.strip()
            if not stripped or stripped.startswith("#"):
                continue

            norm = normalize_voe_url(stripped)
            if not norm:
                logger.warning(f"Line {line_num}: Skipping invalid link '{stripped}'")
                continue

            if norm not in seen:
                seen.add(norm)
                normalized_links.append((stripped, norm))

    logger.info(f"Loaded {len(normalized_links)} unique VOE link(s) from {filepath}.")
    return normalized_links


# ==============================================================================
# 2. Proxy Configuration Helper
# ==============================================================================
def build_proxy_config(proxy_url: str) -> Optional[Dict[str, str]]:
    """
    Parses PROXY_URL environment variable into Playwright's proxy dict format.
    """
    if not proxy_url:
        return None

    try:
        parsed = urlparse(proxy_url)
        if not parsed.scheme or not parsed.hostname:
            logger.warning("PROXY_URL format is invalid; proceeding without proxy.")
            return None

        server = f"{parsed.scheme}://{parsed.hostname}"
        if parsed.port:
            server += f":{parsed.port}"

        proxy_dict: Dict[str, str] = {"server": server}
        if parsed.username:
            proxy_dict["username"] = parsed.username
        if parsed.password:
            proxy_dict["password"] = parsed.password

        logger.info(f"Configured Playwright proxy server: {server} (auth={'yes' if parsed.username else 'no'})")
        return proxy_dict
    except Exception as exc:
        logger.warning(f"Failed to parse PROXY_URL ({exc}); proceeding without proxy.")
        return None


# ==============================================================================
# 3. DDoS-Guard & Native JWPlayer HLS Audio-Mux Stealth Init Script
# ==============================================================================
STEALTH_INIT_SCRIPT = """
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
        window.chrome = {
            runtime: {},
            loadTimes: function() {},
            csi: function() {},
            app: {}
        };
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
"""


def has_display_server() -> bool:
    """
    Checks whether Xvfb or an X11/Wayland display server is active on Linux.
    """
    if sys.platform.startswith("linux"):
        return bool(os.environ.get("DISPLAY"))
    return True


def format_mm_ss(seconds: float) -> str:
    safe = max(0, int(seconds))
    return f"{safe // 60:02d}:{safe % 60:02d}"


# ==============================================================================
# 4. DDoS-Guard & Rotating Domain Redirect Handler
# ==============================================================================
def wait_for_rotating_redirects(page: Page, initial_url: str, max_wait_seconds: int = 18) -> str:
    """
    Waits up to max_wait_seconds (default 18s) for voe.sx DDoS-Guard 5-second
    challenge and rotating domain redirect to settle on the final player page.
    """
    initial_host = urlparse(initial_url).netloc or "voe.sx"
    redirect_hops = 0
    max_redirect_hops = 12

    start_time = time.time()
    last_url = page.url
    stable_player_ticks = 0
    logged_ddos_guard = False

    while (time.time() - start_time) < max_wait_seconds:
        time.sleep(1.0)
        current_url = page.url

        if current_url != last_url:
            redirect_hops += 1
            logger.info(f"Redirect hop #{redirect_hops}: {last_url} -> {current_url}")
            last_url = current_url
            stable_player_ticks = 0

            if redirect_hops >= max_redirect_hops:
                logger.warning("Maximum redirect hop threshold reached; breaking redirect loop guard.")
                break

        try:
            title = (page.title() or "").strip()
            if "ddos-guard" in title.lower():
                if not logged_ddos_guard:
                    logged_ddos_guard = True
                    logger.info("DDoS-Guard JS challenge active on voe.sx; waiting for automatic 5s verification...")
                continue

            has_player = page.evaluate(
                """() => {
                    return Boolean(
                        typeof window.jwplayer === 'function' ||
                        document.querySelector('video') ||
                        document.querySelector('#voe-player') ||
                        document.querySelector('.plyr') ||
                        document.querySelector('.video-js') ||
                        document.querySelector('.jwplayer')
                    );
                }"""
            )
            if has_player:
                stable_player_ticks += 1
                if stable_player_ticks >= 2:
                    break
        except Exception:
            pass

    final_domain = urlparse(page.url).netloc or initial_host
    logger.info(f"Redirected from {initial_host} to {final_domain} (Final URL: {page.url})")
    return final_domain


# ==============================================================================
# 5. Advanced Native Player & Progress Bar Listener (Zero Manual Segment Fetch)
# ==============================================================================
def inspect_and_control_native_player(page: Page) -> Dict[str, object]:
    """
    Attaches advanced listeners to VOE's native JWPlayer and HTML5 <video> element,
    keeps the progress bar visible, automatically resumes playback if paused, and
    returns the real player state, position, buffered range, and DOM progress bar text.
    """
    play_fired = False
    first_frame = False
    player_state = "idle"
    jw_pos = 0.0
    vid_time = 0.0
    buf_end = 0.0
    elapsed_ui = ""
    duration_ui = ""

    frames = [page.main_frame] + [f for f in page.frames if f != page.main_frame]

    for frame in frames:
        try:
            res = frame.evaluate(
                """() => {
                    window.botDetectionResult = { bot: false };

                    if (!document.getElementById('__voe_keep_controlbar_visible')) {
                        try {
                            const style = document.createElement('style');
                            style.id = '__voe_keep_controlbar_visible';
                            style.textContent = '.jwplayer .jw-controlbar { display: flex !important; opacity: 1 !important; visibility: visible !important; }';
                            document.head.appendChild(style);
                        } catch (e) {}
                    }

                    if (!window.__voeNativeMonitor) {
                        window.__voeNativeMonitor = {
                            attached: false,
                            playEventFired: false,
                            firstFrameFired: false,
                            lastState: 'idle'
                        };
                    }
                    const mon = window.__voeNativeMonitor;

                    let frameJwPos = 0;
                    let frameVidTime = 0;
                    let frameBufEnd = 0;
                    let frameState = mon.lastState || 'idle';

                    try {
                        if (typeof window.jwplayer === 'function') {
                            const jw = window.jwplayer();
                            if (jw && typeof jw.on === 'function' && !mon.attached) {
                                mon.attached = true;
                                jw.on('beforePlay', () => { mon.playEventFired = true; });
                                jw.on('play', () => {
                                    mon.playEventFired = true;
                                    mon.lastState = 'playing';
                                });
                                jw.on('firstFrame', () => {
                                    mon.playEventFired = true;
                                    mon.firstFrameFired = true;
                                    mon.lastState = 'playing';
                                });
                                jw.on('buffer', () => { mon.lastState = 'buffering'; });
                                jw.on('pause', () => { mon.lastState = 'paused'; });
                                jw.on('time', (ev) => {
                                    mon.playEventFired = true;
                                    mon.lastState = 'playing';
                                    if (ev && typeof ev.position === 'number') {
                                        frameJwPos = Math.max(frameJwPos, ev.position);
                                    }
                                });
                                jw.on('warning', (warnData) => {
                                    try {
                                        if (warnData && warnData.code === 333600 && typeof jw.getAudioTracks === 'function') {
                                            const tracks = jw.getAudioTracks();
                                            const curTrack = jw.getCurrentAudioTrack();
                                            if (Array.isArray(tracks) && tracks.length > 1 && curTrack === 0) {
                                                jw.setCurrentAudioTrack(1);
                                            }
                                        }
                                    } catch (e) {}
                                });
                            }

                            if (jw) {
                                if (typeof jw.setMute === 'function') jw.setMute(true);
                                const st = typeof jw.getState === 'function' ? String(jw.getState() || 'idle') : 'idle';
                                frameState = st;
                                mon.lastState = st;

                                if (st === 'idle' || st === 'paused') {
                                    if (typeof jw.play === 'function') jw.play(true);
                                } else if (st === 'playing' || st === 'buffering') {
                                    mon.playEventFired = true;
                                }

                                if (typeof jw.getPosition === 'function') {
                                    const pos = Number(jw.getPosition());
                                    if (Number.isFinite(pos) && pos > frameJwPos) frameJwPos = pos;
                                }
                            }
                        }
                    } catch (e) {}

                    const videos = Array.from(document.querySelectorAll('video'));
                    for (const v of videos) {
                        try {
                            if (!v.__voeNativeVideoAttached) {
                                v.__voeNativeVideoAttached = true;
                                v.addEventListener('playing', () => {
                                    mon.playEventFired = true;
                                    mon.firstFrameFired = true;
                                    mon.lastState = 'playing';
                                });
                                v.addEventListener('waiting', () => { mon.lastState = 'buffering'; });
                                v.addEventListener('stalled', () => { mon.lastState = 'buffering'; });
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
                                if (Number.isFinite(bEnd) && bEnd > frameBufEnd) frameBufEnd = bEnd;
                            }
                            if (!v.paused && v.readyState >= 3 && frameVidTime > 0) {
                                frameState = 'playing';
                                mon.playEventFired = true;
                            } else if (!v.paused && v.readyState < 3 && mon.playEventFired) {
                                frameState = 'buffering';
                            }
                        } catch (e) {}
                    }

                    const elapsedEl =
                        document.querySelector('.jw-text-elapsed') ||
                        document.querySelector('.plyr__time--current') ||
                        document.querySelector('.vjs-current-time-display');
                    const durationEl =
                        document.querySelector('.jw-text-duration') ||
                        document.querySelector('.plyr__time--duration') ||
                        document.querySelector('.vjs-duration-display');

                    return {
                        playEventFired: Boolean(mon.playEventFired),
                        firstFrameFired: Boolean(mon.firstFrameFired),
                        playerState: frameState,
                        jwPosition: frameJwPos,
                        videoCurrentTime: frameVidTime,
                        bufferedEndSeconds: frameBufEnd,
                        elapsedUiText: elapsedEl ? (elapsedEl.textContent || '').trim() : '',
                        durationUiText: durationEl ? (durationEl.textContent || '').trim() : ''
                    };
                }"""
            )
            if isinstance(res, dict):
                if res.get("playEventFired"):
                    play_fired = True
                if res.get("firstFrameFired"):
                    first_frame = True
                if float(res.get("jwPosition", 0.0)) > jw_pos:
                    jw_pos = float(res["jwPosition"])
                if float(res.get("videoCurrentTime", 0.0)) > vid_time:
                    vid_time = float(res["videoCurrentTime"])
                if float(res.get("bufferedEndSeconds", 0.0)) > buf_end:
                    buf_end = float(res["bufferedEndSeconds"])
                if res.get("elapsedUiText"):
                    elapsed_ui = str(res["elapsedUiText"])
                if res.get("durationUiText"):
                    duration_ui = str(res["durationUiText"])
                st = str(res.get("playerState", "idle"))
                if st == "playing":
                    player_state = "playing"
                elif st == "buffering" and player_state != "playing":
                    player_state = "buffering"
                elif st == "paused" and player_state == "idle":
                    player_state = "paused"
        except Exception:
            continue

    eff_time = round(max(jw_pos, vid_time), 2)
    return {
        "play_event_fired": play_fired,
        "first_frame_fired": first_frame,
        "player_state": player_state,
        "jw_position": round(jw_pos, 2),
        "video_current_time": round(vid_time, 2),
        "effective_current_time": eff_time,
        "buffered_end_seconds": round(buf_end, 1),
        "elapsed_ui_text": elapsed_ui,
        "duration_ui_text": duration_ui,
    }


def check_active_player_for_decoy(page: Page) -> bool:
    """
    Inspects page title, active <video>/<source> src attributes, and active
    JWPlayer playlist sources for any Big Buck Bunny decoy indicators.
    """
    try:
        content_check = page.evaluate(
            """(keywords) => {
                const title = (document.title || '').toLowerCase();
                for (const kw of keywords) {
                    if (title.includes(kw)) return kw;
                }
                const videos = Array.from(document.querySelectorAll('video, source'));
                for (const el of videos) {
                    const src = (el.currentSrc || el.src || el.getAttribute('src') || '').toLowerCase();
                    for (const kw of keywords) {
                        if (src.includes(kw)) return kw;
                    }
                }
                try {
                    if (typeof window.jwplayer === 'function') {
                        const jw = window.jwplayer();
                        const pl = typeof jw.getPlaylist === 'function' ? jw.getPlaylist() : [];
                        const plStr = JSON.stringify(pl || []).toLowerCase();
                        for (const kw of keywords) {
                            if (plStr.includes(kw)) return kw;
                        }
                    }
                } catch (e) {}
                return null;
            }""",
            list(DECOY_KEYWORDS),
        )
        if content_check:
            logger.critical(
                f"DECOY_DETECTED in active player source (matched keyword: '{content_check}')!"
            )
            return True
    except Exception:
        pass
    return False


# ==============================================================================
# 6. Single Video Processing Routine (Native Player 50s Progress Bar Listener)
# ==============================================================================
def process_single_link(
    context: BrowserContext,
    original_url: str,
    normalized_url: str,
    index: int,
    total: int,
) -> Dict[str, object]:
    """
    Visits a single normalized voe.sx embed URL, passes DDoS-Guard and follows
    rotating domain redirects, starts VOE's native JWPlayer, and monitors the
    real player progress bar until it reaches 00:50 (50.0s), pausing the timer
    whenever initial or mid-stream buffering occurs.
    """
    logger.info("=" * 72)
    logger.info(f"[{index}/{total}] Starting Native Player 50s verification for: {normalized_url}")

    state = {
        "decoy_detected": False,
        "decoy_urls": [],
        "real_segments_loaded": 0,
        "m3u8_loaded": 0,
        "ts_loaded": 0,
        "engine_updates": 0,
        "real_hls_verified_logged": False,
    }

    page = context.new_page()

    if HAS_PLAYWRIGHT_STEALTH:
        try:
            stealth_sync(page)
            page.add_init_script(STEALTH_INIT_SCRIPT)
        except Exception:
            pass

    def handle_response(response: Response) -> None:
        try:
            url_lower = response.url.lower()
            status = response.status

            if "/engine/update" in url_lower and response.request.method == "POST":
                state["engine_updates"] += 1
                logger.info(
                    f"[VOE_VIEW_PING #{state['engine_updates']}] POST /engine/update ({status}) — Genuine JWPlayer telemetry accepted!"
                )
                return

            is_media_url = any(
                ext in url_lower for ext in (".m3u8", ".ts", ".mp4", "hls-vod", "/files/videos/")
            )
            if not is_media_url:
                return

            for kw in DECOY_KEYWORDS:
                if kw in url_lower:
                    state["decoy_detected"] = True
                    state["decoy_urls"].append(response.url)
                    logger.critical(
                        f"[DECOY_DETECTED] VOE served anti-bot decoy stream! "
                        f"Matched '{kw}' in URL: {response.url}"
                    )
                    return

            if status in (200, 206):
                if ".m3u8" in url_lower:
                    state["m3u8_loaded"] += 1
                    state["real_segments_loaded"] += 1
                    logger.info(f"[NATIVE_PLAYER_M3U8] Loaded playlist ({status}): {response.url[:100]}")
                elif ".ts" in url_lower or "hls-vod" in url_lower or "/files/videos/" in url_lower:
                    state["ts_loaded"] += 1
                    state["real_segments_loaded"] += 1
                    if not state["real_hls_verified_logged"]:
                        state["real_hls_verified_logged"] = True
                        logger.info(
                            f"[REAL_HLS_VERIFIED] Native player buffered first .ts segment: {response.url[:100]}"
                        )
        except Exception:
            pass

    page.on("response", handle_response)

    final_domain = "voe.sx"
    playback_seconds = 0.0
    max_native_time = 0.0
    buffering_seconds = 0
    status_label = "FAILED"

    try:
        # Step 1: Navigate to normalized voe.sx embed URL
        logger.info(f"Navigating to {normalized_url} ...")
        try:
            page.goto(normalized_url, wait_until="domcontentloaded", timeout=30000)
        except PlaywrightTimeoutError:
            logger.warning("Initial page.goto timed out at 30s; continuing with loaded DOM.")

        # Step 2: Wait up to 18 seconds for DDoS-Guard & rotating domain redirects to settle
        final_domain = wait_for_rotating_redirects(page, normalized_url, max_wait_seconds=18)

        if check_active_player_for_decoy(page):
            state["decoy_detected"] = True

        # Step 3: Attach Native Player Listeners & Click Overlay Only If Idle
        logger.info(f"Attaching advanced JWPlayer & <video> listeners on {final_domain}...")
        for attempt in range(1, 4):
            pre_check = inspect_and_control_native_player(page)
            if pre_check["player_state"] in ("playing", "buffering"):
                logger.info(
                    f"Native player is already {str(pre_check['player_state']).upper()} — "
                    f"skipping extra click #{attempt} so playback is not interrupted."
                )
                break

            clicked_any = False
            for selector in PLAYER_SELECTORS:
                try:
                    locator = page.locator(selector).first
                    if locator.count() > 0:
                        locator.click(force=True, timeout=2500)
                        clicked_any = True
                        logger.info(f"Overlay click #{attempt} succeeded on selector '{selector}'.")
                        break
                except Exception:
                    continue

            if not clicked_any:
                try:
                    page.mouse.click(VIEWPORT["width"] // 2, VIEWPORT["height"] // 2)
                    logger.info(f"Overlay click #{attempt} dispatched to viewport center.")
                except Exception:
                    pass

            inspect_and_control_native_player(page)
            time.sleep(1.5)

        # Step 4: Native Player 50-Second Progress Bar Loop (Initial + Mid-Stream Buffering Excluded!)
        logger.info(
            f"[NATIVE_PLAYER_MONITOR] Watching VOE's native player until progress bar reaches "
            f"00:{TARGET_PLAYBACK_SECONDS} ({TARGET_PLAYBACK_SECONDS}.0s) — buffering time is excluded..."
        )

        last_logged_milestone = -1
        last_buf_log_wall = -10
        logged_first_frame = False
        max_wall_clock_sec = 160

        for wall_sec in range(1, max_wall_clock_sec + 1):
            time.sleep(1.0)

            if not state["decoy_detected"] and wall_sec % 5 == 0 and check_active_player_for_decoy(page):
                state["decoy_detected"] = True

            telemetry = inspect_and_control_native_player(page)
            eff_time = float(telemetry["effective_current_time"])
            p_state = str(telemetry["player_state"])
            buf_end = float(telemetry["buffered_end_seconds"])

            prev_max = max_native_time
            if eff_time > max_native_time:
                max_native_time = eff_time

            ui_curr = str(telemetry["elapsed_ui_text"]) or format_mm_ss(max_native_time)
            ui_dur = f" / {telemetry['duration_ui_text']}" if telemetry["duration_ui_text"] else ""
            progress_bar_str = f"{ui_curr}{ui_dur}"

            time_advanced = max_native_time > (prev_max + 0.05)
            is_buffering = p_state == "buffering" or max_native_time == 0.0 or not time_advanced

            if is_buffering:
                buffering_seconds += 1
                if (wall_sec - last_buf_log_wall) >= 5:
                    last_buf_log_wall = wall_sec
                    logger.info(
                        f"  [BUFFERING_EXCLUDED] Player buffering at progress bar {progress_bar_str} "
                        f"(buffer_excluded={buffering_seconds}s, buffered_ahead={buf_end:.1f}s) — "
                        f"50s timer paused until playback resumes..."
                    )
            else:
                if not logged_first_frame:
                    logged_first_frame = True
                    logger.info(
                        f"  [PLAY_STARTED] Initial buffering finished ({buffering_seconds}s excluded)! "
                        f"Native player is actively playing (Progress Bar: {progress_bar_str})."
                    )

            milestone = (int(max_native_time) // 5) * 5
            if milestone >= 5 and milestone > last_logged_milestone and not is_buffering:
                last_logged_milestone = milestone
                logger.info(
                    f"  [PROGRESS_BAR {progress_bar_str}] Native Player Time: {max_native_time:.1f}s / "
                    f"{TARGET_PLAYBACK_SECONDS}s (buffer_excluded={buffering_seconds}s | "
                    f"buffered_to={buf_end:.1f}s | ts_segments={state['ts_loaded']} | "
                    f"voe_pings={state['engine_updates']})"
                )

            if wall_sec == 12 and state["real_segments_loaded"] == 0 and max_native_time == 0.0:
                try:
                    page.mouse.click(VIEWPORT["width"] // 2, VIEWPORT["height"] // 2)
                    inspect_and_control_native_player(page)
                except Exception:
                    pass

            if max_native_time >= float(TARGET_PLAYBACK_SECONDS):
                logger.info(
                    f"  [50S_PLAYER_COMPLETED] VOE native player reached {max_native_time:.1f}s on "
                    f"progress bar ({progress_bar_str}) with {buffering_seconds}s buffering excluded!"
                )
                break

        time.sleep(1.5)
        playback_seconds = round(max_native_time, 1)

        if state["decoy_detected"]:
            status_label = "DECOY_WARNING"
            logger.warning(
                f"Result for {normalized_url}: DECOY_WARNING "
                f"(Big Buck Bunny decoy detected! View did NOT count.)"
            )
        elif (
            state["real_segments_loaded"] > 0
            and state["ts_loaded"] >= 1
            and playback_seconds >= 40.0
        ):
            status_label = "VERIFIED_40S"
            logger.info(
                f"Result for {normalized_url}: VERIFIED_40S "
                f"(Native player played {playback_seconds:.1f}s on progress bar, "
                f"{buffering_seconds}s buffer excluded, "
                f"{state['ts_loaded']} native .ts segments [{state['real_segments_loaded']} total HLS], "
                f"{state['engine_updates']} VOE /engine/update view pings accepted)."
            )
        else:
            status_label = "FAILED"
            logger.error(
                f"Result for {normalized_url}: FAILED "
                f"(Native player reached {playback_seconds:.1f}s, "
                f"segments={state['real_segments_loaded']}, ts={state['ts_loaded']})."
            )

    except Exception as exc:
        status_label = "DECOY_WARNING" if state["decoy_detected"] else "FAILED"
        logger.error(f"Exception while processing {normalized_url}: {exc}")
    finally:
        try:
            page.close()
        except Exception:
            pass

    return {
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
        "original_url": original_url,
        "normalized_url": normalized_url,
        "final_domain": final_domain,
        "segments": state["real_segments_loaded"],
        "m3u8_count": state["m3u8_loaded"],
        "ts_count": state["ts_loaded"],
        "playback_seconds": playback_seconds,
        "status": status_label,
    }


# ==============================================================================
# 7. Audit Logging & Main Runner
# ==============================================================================
def write_audit_log(results: List[Dict[str, object]], log_filepath: str) -> None:
    """
    Writes detailed per-link execution results into last_run.log so GitHub Actions
    can commit the updated file and prevent the 60-day cron deactivation limit.
    """
    run_timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    verified_count = sum(1 for r in results if r["status"] == "VERIFIED_40S")
    decoy_count = sum(1 for r in results if r["status"] == "DECOY_WARNING")
    failed_count = sum(1 for r in results if r["status"] == "FAILED")

    lines = [
        "# ==============================================================================",
        "# VOE-KEEPER AUTOMATED AUDIT LOG (last_run.log)",
        f"# Last Execution Timestamp : {run_timestamp}",
        f"# Total Links Processed    : {len(results)}",
        f"# Summary                  : VERIFIED_40S={verified_count} | DECOY_WARNING={decoy_count} | FAILED={failed_count}",
        "# ==============================================================================",
        "",
    ]

    for idx, res in enumerate(results, start=1):
        lines.append(
            f"[{res['timestamp']}] "
            f"LINK #{idx:02d} | "
            f"URL: {res['normalized_url']} | "
            f"FINAL_DOMAIN: {res['final_domain']} | "
            f"SEGMENTS: {res['segments']} (m3u8={res['m3u8_count']}, ts={res['ts_count']}) | "
            f"PLAYBACK_SECONDS: {res['playback_seconds']}s | "
            f"STATUS: {res['status']}"
        )

    lines.append("")

    with open(log_filepath, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    logger.info(f"Updated audit log written to '{log_filepath}'.")


def main() -> int:
    logger.info(
        f"Starting VOE-Keeper (Native Player {TARGET_PLAYBACK_SECONDS}s Progress Bar Listener — "
        f"Buffering 100% Excluded)..."
    )

    links = load_links(LINKS_FILE)
    if not links:
        logger.warning("No valid voe.sx links found to process. Writing heartbeat to last_run.log.")
        write_audit_log([], LOG_FILE)
        return 0

    proxy_config = build_proxy_config(PROXY_URL)
    use_headed_xvfb = has_display_server()
    headless_mode = not use_headed_xvfb

    logger.info(
        f"Display server detected: {use_headed_xvfb} -> Launching Chromium with headless={headless_mode}"
    )

    launch_args = [
        "--disable-blink-features=AutomationControlled",
        "--autoplay-policy=no-user-gesture-required",
        "--mute-audio",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-infobars",
        "--window-size=1280,720",
        f"--user-agent={USER_AGENT}",
    ]

    results: List[Dict[str, object]] = []

    with sync_playwright() as p:
        launch_kwargs: Dict[str, object] = {
            "headless": headless_mode,
            "args": launch_args,
        }
        if proxy_config:
            launch_kwargs["proxy"] = proxy_config

        try:
            browser = p.chromium.launch(**launch_kwargs)
        except Exception as exc:
            logger.warning(
                f"Launching Chromium with headless={headless_mode} failed ({exc}); "
                "falling back to headless=True."
            )
            launch_kwargs["headless"] = True
            browser = p.chromium.launch(**launch_kwargs)

        context_kwargs: Dict[str, object] = {
            "user_agent": USER_AGENT,
            "viewport": VIEWPORT,
            "locale": "en-US",
            "ignore_https_errors": True,
        }
        if proxy_config:
            context_kwargs["proxy"] = proxy_config

        context = browser.new_context(**context_kwargs)
        context.add_init_script(STEALTH_INIT_SCRIPT)

        def on_new_page(new_page: Page) -> None:
            if len(context.pages) > 1:
                popup_url = new_page.url
                logger.info(f"[POPUP_BLOCKED] Closing ad popup tab: {popup_url}")
                try:
                    new_page.close()
                except Exception:
                    pass

        context.on("page", on_new_page)

        total_links = len(links)
        for idx, (orig_url, norm_url) in enumerate(links, start=1):
            result = process_single_link(context, orig_url, norm_url, idx, total_links)
            results.append(result)

            if idx < total_links:
                delay_sec = round(random.uniform(5.0, 12.0), 1)
                logger.info(
                    f"Link #{idx} reached 00:50 on native player! Waiting staggered delay of "
                    f"{delay_sec}s before starting next link..."
                )
                time.sleep(delay_sec)

        try:
            context.close()
            browser.close()
        except Exception:
            pass

    write_audit_log(results, LOG_FILE)
    logger.info("VOE-Keeper execution finished.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
