// IftaarSync content script — injected into YouTube pages.
// Listens for 'seekBack' messages from the popup and manipulates the live
// stream player so the origin city's Sehri/Iftaar lines up with the user's.

// Guard against duplicate injection (e.g., user presses sync twice quickly).
if (window.__iftaarSyncInjected) {
  // Already listening — nothing to do.
} else {
  window.__iftaarSyncInjected = true;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action === 'seekBack') {
      handleSeekBack(message.seconds)
        .then((result) => sendResponse(result))
        .catch((err)   => sendResponse({ success: false, error: err.message }));
      return true;
    }

    if (message.action === 'detectChannel') {
      const info = getStreamInfo();
      sendResponse(info);
      return false;
    }

    if (message.action === 'showOverlay') {
      showSyncOverlay(message);
      sendResponse({ ok: true });
      return false;
    }

    if (message.action === 'getGeolocation') {
      if (!navigator.geolocation) {
        sendResponse({ error: 'Geolocation is not supported by this browser.' });
        return false;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => sendResponse({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => sendResponse({ error: 'Location access denied. Please allow location permission in the browser prompt and try again.' }),
        { enableHighAccuracy: false, timeout: 10000 }
      );
      return true; // keep channel open for async response
    }

    return false;
  });
}

// ─── Seek implementation ──────────────────────────────────────────────────────

async function handleSeekBack(seekSeconds) {
  const video = await waitForVideo();

  if (!video) {
    return { success: false, error: 'No video element found on this page. Make sure a YouTube video is playing.' };
  }

  // Ensure the seekable range is populated (may be empty briefly at start).
  await waitForSeekable(video);

  if (!video.seekable || video.seekable.length === 0) {
    return { success: false, error: 'This video does not appear to be seekable. Make sure it is a live stream with DVR enabled.' };
  }

  const liveEdge   = video.seekable.end(0);

  // Snap to live edge first to ensure a consistent starting point,
  // e.g. if the user previously rewound or used a different city.
  video.currentTime = liveEdge;
  // Brief wait for the player to settle at live edge before seeking back.
  await new Promise(r => setTimeout(r, 300));

  // Re-read after snapping — the range may have shifted slightly.
  const freshEdge  = video.seekable.end(0);
  const dvrStart   = video.seekable.start(0);
  const dvrWindow  = freshEdge - dvrStart;   // seconds
  const targetTime = freshEdge - seekSeconds;

  if (targetTime < dvrStart) {
    return {
      success:      false,
      dvrLimited:   true,
      maxAvailable: Math.floor(dvrWindow),
    };
  }

  // Pause briefly, seek, then resume to avoid buffering artefacts on some builds.
  const wasPaused = video.paused;
  video.currentTime = targetTime;

  if (!wasPaused) {
    // YouTube sometimes pauses on seek; ensure we're playing.
    try { await video.play(); } catch { /* ignore AbortError */ }
  }

  return { success: true };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Wait up to ~5 s for a <video> element to appear in the DOM.
 * YouTube renders the player asynchronously after navigation.
 */
function waitForVideo(timeoutMs = 5000) {
  return new Promise((resolve) => {
    const existing = document.querySelector('video');
    if (existing) { resolve(existing); return; }

    const observer = new MutationObserver(() => {
      const el = document.querySelector('video');
      if (el) { observer.disconnect(); clearTimeout(timer); resolve(el); }
    });

    observer.observe(document.documentElement, { childList: true, subtree: true });

    const timer = setTimeout(() => {
      observer.disconnect();
      resolve(null);
    }, timeoutMs);
  });
}

// ─── Sync overlay ─────────────────────────────────────────────────────────────

let _overlayInterval = null;

function showSyncOverlay({ originLabel, userLabel, originTz, userTz, seekSeconds }) {
  // Remove existing overlay if any
  const old = document.getElementById('iftaarsync-overlay');
  if (old) old.remove();
  if (_overlayInterval) { clearInterval(_overlayInterval); _overlayInterval = null; }

  const container = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
  if (!container) return;

  const overlay = document.createElement('div');
  overlay.id = 'iftaarsync-overlay';
  overlay.style.cssText = [
    'position: absolute',
    'top: 12px',
    'left: 12px',
    'z-index: 9999',
    'background: rgba(0,0,0,0.72)',
    'backdrop-filter: blur(6px)',
    '-webkit-backdrop-filter: blur(6px)',
    'border-radius: 8px',
    'padding: 8px 12px',
    'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'font-size: 12px',
    'color: #e8e8e8',
    'pointer-events: auto',
    'user-select: none',
    'line-height: 1.4',
    'display: flex',
    'align-items: center',
    'gap: 8px',
    'cursor: default',
    'transition: opacity 0.2s',
  ].join(';');

  overlay.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">
      <span style="font-size:10px;color:#888;text-transform:uppercase;letter-spacing:0.5px">${esc(originLabel)}</span>
      <span id="iftaarsync-origin-time" style="font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;color:#fff"></span>
    </div>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4a9eff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="5" y1="12" x2="19" y2="12"/>
      <polyline points="12 5 19 12 12 19"/>
    </svg>
    <div style="display:flex;flex-direction:column;align-items:flex-start;gap:2px">
      <span style="font-size:10px;color:#888;text-transform:uppercase;letter-spacing:0.5px">${esc(userLabel)}</span>
      <span id="iftaarsync-user-time" style="font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;color:#4a9eff"></span>
    </div>
    <button id="iftaarsync-close" style="background:none;border:none;color:#666;cursor:pointer;padding:0 0 0 4px;font-size:14px;line-height:1" title="Close overlay">&times;</button>
  `;

  container.style.position = 'relative';
  container.appendChild(overlay);

  // Close button
  document.getElementById('iftaarsync-close').addEventListener('click', () => {
    overlay.remove();
    if (_overlayInterval) { clearInterval(_overlayInterval); _overlayInterval = null; }
  });

  // Fade on hover over video area (don't obscure content)
  overlay.addEventListener('mouseenter', () => overlay.style.opacity = '0.3');
  overlay.addEventListener('mouseleave', () => overlay.style.opacity = '1');

  // Live clock updater
  function tick() {
    const now = Date.now();
    // Origin "virtual" time = what time it was in origin city when this content was broadcast
    const originVirtualMs = now - seekSeconds * 1000;
    const originEl = document.getElementById('iftaarsync-origin-time');
    const userEl   = document.getElementById('iftaarsync-user-time');
    if (originEl) originEl.textContent = fmtClock(originVirtualMs, originTz);
    if (userEl)   userEl.textContent   = fmtClock(now, userTz);
  }

  tick();
  _overlayInterval = setInterval(tick, 1000);
}

function fmtClock(utcMs, timezone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour:     '2-digit',
    minute:   '2-digit',
    second:   '2-digit',
    hour12:   true,
  }).format(new Date(utcMs));
}

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

// ─── Channel / title detection ────────────────────────────────────────────────

function getStreamInfo() {
  const pageTitle = document.title || '';
  const videoTitle = (document.querySelector('#above-the-fold ytd-watch-metadata yt-formatted-string.ytd-watch-metadata') ||
                      document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
                      document.querySelector('h1.title yt-formatted-string') ||
                      document.querySelector('#info-contents yt-formatted-string.ytd-video-primary-info-renderer'));
  const channelEl = document.querySelector('#channel-name yt-formatted-string a') ||
                    document.querySelector('#owner-name a') ||
                    document.querySelector('ytd-channel-name yt-formatted-string a');

  return {
    pageTitle,
    videoTitle: videoTitle ? videoTitle.textContent.trim() : '',
    channelName: channelEl ? channelEl.textContent.trim() : '',
  };
}

/**
 * Wait until video.seekable is non-empty (filled after the initial manifest
 * is loaded by the player), or until the timeout passes.
 */
function waitForSeekable(video, timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (video.seekable && video.seekable.length > 0) { resolve(); return; }

    const check = setInterval(() => {
      if (video.seekable && video.seekable.length > 0) {
        clearInterval(check);
        clearTimeout(timer);
        resolve();
      }
    }, 100);

    const timer = setTimeout(() => {
      clearInterval(check);
      resolve(); // Proceed anyway; handleSeekBack will surface a friendly error.
    }, timeoutMs);
  });
}
