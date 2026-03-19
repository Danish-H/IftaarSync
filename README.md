# IftaarSync

IftaarSync is a Chrome extension that aligns YouTube live streams with your local Ramadan event timing.

It calculates how far to rewind a live stream so that, at your next Sehri (Fajr) or Iftaar (Maghrib), you are watching the origin city's corresponding event on the stream.

## What It Does

- Accepts your location and stream-origin location by city/country.
- Supports optional GPS mode for your location (latitude/longitude).
- Supports origin auto-detection from known YouTube channels.
- Fetches prayer times from Aladhan API with selectable calculation methods.
- Calculates and applies rewind on YouTube live streams with DVR.
- Snaps to live edge before rewinding for consistent results.
- Shows a small in-player overlay with live clocks:
  - Origin virtual time (what time it was at origin when current segment aired)
  - Your local real time
- Shows detailed sync info in popup (event, city times, rewind amount).

## How The Sync Works

At a high level:

- Find your next Ramadan event time (Fajr or Maghrib).
- Find the origin city's most recent occurrence of the same event.
- Compute seek offset:

```text
seek_back = user_next_event_time - origin_recent_same_event_time
```

When applied to the live stream, this makes the stream segment shown at your event time correspond to the origin city's event.

## Prayer Time Sources

- API: https://api.aladhan.com/v1
- Endpoints used:
  - timingsByCity for city/country lookups
  - timings for latitude/longitude lookups
- Timezone handling uses IANA timezones returned by Aladhan and browser Intl APIs.

## Features Included

### Location Input

- City autocomplete with country autofill for both user and origin inputs.
- Country autocomplete from a curated city-country list.
- GPS toggle for your location:
  - Requests browser location permission through the YouTube page context.
  - Locks input fields to lat/lng while active.

### Origin Detection

- Regex-based channel detection from page title, video title, and channel name.
- Includes mappings for channels such as ARY, Geo News, Hum TV/News, Samaa, Bol News, Dawn News, Dunya News, Aaj Tak, NDTV, TRT, Al Jazeera, and more.

### YouTube Live Control

- Requires a YouTube live stream with DVR enabled.
- Validates seekable range and reports DVR limitation if required rewind exceeds available window.
- Attempts content-script injection for already-open tabs.

### Overlay

- Renders on top-left of YouTube player.
- Updates clocks every second.
- Includes close button.

## Permissions and Why They Are Needed

- activeTab: access currently active YouTube tab for messaging/injection.
- scripting: inject content script when needed on open tabs.
- storage: persist user preferences and toggles.
- host permission https://www.youtube.com/*: interact with YouTube page/video element.
- host permission https://api.aladhan.com/*: fetch prayer timing data.

## Project Structure

- manifest.json: MV3 manifest and extension configuration.
- popup.html: popup markup.
- popup.css: popup styles.
- popup.js: popup logic, prayer-time math, API integration, messaging.
- content.js: YouTube-side logic for seeking, stream info detection, geolocation, overlay rendering.

## Local Development

## Requirements

- Google Chrome (current version)

## Run / Load

1. Open Chrome and go to chrome://extensions
2. Enable Developer mode.
3. Click Load unpacked.
4. Select this project folder.
5. Open a YouTube live stream with DVR and test from the extension popup.

## Notes and Limitations

- Works only on YouTube pages.
- Rewind amount is limited by the stream's DVR window.
- Geolocation permission prompt is browser-controlled and can be denied by user settings.
- Accuracy depends on Aladhan prayer-time data and selected calculation method.

## Version

- Current manifest version: 1.0
