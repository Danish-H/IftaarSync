// IftaarSync content script — injected into YouTube pages.
// Listens for 'seekBack' messages from the popup and manipulates the live
// stream player so the origin city's Sehri/Iftaar lines up with the user's.

// Guard against duplicate injection (e.g., user presses sync twice quickly).
if (window.__iftaarSyncInjected) {
  // Already listening — nothing to do.
} else {
  window.__iftaarSyncInjected = true;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action !== 'seekBack') return false;

    handleSeekBack(message.seconds)
      .then((result) => sendResponse(result))
      .catch((err)   => sendResponse({ success: false, error: err.message }));

    // Return true to keep the message channel open for the async response.
    return true;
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
  const dvrStart   = video.seekable.start(0);
  const dvrWindow  = liveEdge - dvrStart;   // seconds
  const targetTime = liveEdge - seekSeconds;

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
