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
