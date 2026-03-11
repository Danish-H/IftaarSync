// ─── Constants ────────────────────────────────────────────────────────────────

const STORAGE_KEYS = ['userCity', 'userCountry', 'originCity', 'originCountry', 'calcMethod',
                      'userGpsActive', 'userLat', 'userLng', 'originDetectActive'];
const ALADHAN_BASE = 'https://api.aladhan.com/v1';

// ─── Channel → Origin mapping ─────────────────────────────────────────────────
// Each entry: [regex pattern tested against page title / video title / channel name, city, country]

const CHANNEL_ORIGIN_MAP = [
  [/\bARY\b/i,                   'Karachi',   'Pakistan'],
  [/\bGeo\s*News\b/i,            'Karachi',   'Pakistan'],
  [/\bHum\s*(TV|News)\b/i,       'Karachi',   'Pakistan'],
  [/\bSamaa\b/i,                 'Karachi',   'Pakistan'],
  [/\bBol\s*News\b/i,            'Karachi',   'Pakistan'],
  [/\bDawn\s*News\b/i,           'Karachi',   'Pakistan'],
  [/\bExpress\s*News\b/i,        'Karachi',   'Pakistan'],
  [/\b92\s*News\b/i,             'Islamabad', 'Pakistan'],
  [/\bDunya\s*News\b/i,          'Lahore',    'Pakistan'],
  [/\bAaj\s*Tak\b/i,             'Delhi',     'India'],
  [/\bNDTV\b/i,                  'Delhi',     'India'],
  [/\bRepublic\b.*\bTV\b/i,      'Mumbai',    'India'],
  [/\bAl\s*Jazeera\b/i,          'Doha',      'Qatar'],
  [/\bTRT\b/i,                   'Istanbul',  'Turkey'],
  [/\bMBC\b/i,                   'Riyadh',    'Saudi Arabia'],
  [/\bAl\s*Arabiya\b/i,          'Dubai',     'UAE'],
];

function detectOriginFromText(text) {
  for (const [pattern, city, country] of CHANNEL_ORIGIN_MAP) {
    if (pattern.test(text)) return { city, country };
  }
  return null;
}

// ─── City → Country database ──────────────────────────────────────────────────
// Covers major cities relevant to Ramadan viewers + common world cities.

const CITY_DB = [
  // Pakistan
  ['Karachi', 'Pakistan'], ['Lahore', 'Pakistan'], ['Islamabad', 'Pakistan'],
  ['Rawalpindi', 'Pakistan'], ['Faisalabad', 'Pakistan'], ['Peshawar', 'Pakistan'],
  ['Multan', 'Pakistan'], ['Quetta', 'Pakistan'], ['Sialkot', 'Pakistan'],
  ['Hyderabad', 'Pakistan'],
  // India
  ['Mumbai', 'India'], ['Delhi', 'India'], ['New Delhi', 'India'],
  ['Bangalore', 'India'], ['Hyderabad', 'India'], ['Chennai', 'India'],
  ['Kolkata', 'India'], ['Lucknow', 'India'], ['Ahmedabad', 'India'],
  ['Jaipur', 'India'], ['Srinagar', 'India'],
  // Bangladesh
  ['Dhaka', 'Bangladesh'], ['Chittagong', 'Bangladesh'], ['Sylhet', 'Bangladesh'],
  // Saudi Arabia
  ['Makkah', 'Saudi Arabia'], ['Mecca', 'Saudi Arabia'], ['Madinah', 'Saudi Arabia'],
  ['Medina', 'Saudi Arabia'], ['Riyadh', 'Saudi Arabia'], ['Jeddah', 'Saudi Arabia'],
  ['Dammam', 'Saudi Arabia'],
  // UAE
  ['Dubai', 'UAE'], ['Abu Dhabi', 'UAE'], ['Sharjah', 'UAE'],
  // Turkey
  ['Istanbul', 'Turkey'], ['Ankara', 'Turkey'], ['Izmir', 'Turkey'],
  // Egypt
  ['Cairo', 'Egypt'], ['Alexandria', 'Egypt'],
  // Malaysia / Indonesia
  ['Kuala Lumpur', 'Malaysia'], ['Jakarta', 'Indonesia'],
  // Iraq / Iran
  ['Baghdad', 'Iraq'], ['Tehran', 'Iran'], ['Isfahan', 'Iran'],
  // Jordan / Palestine / Lebanon / Syria
  ['Amman', 'Jordan'], ['Jerusalem', 'Palestine'], ['Beirut', 'Lebanon'],
  ['Damascus', 'Syria'],
  // North Africa
  ['Casablanca', 'Morocco'], ['Tunis', 'Tunisia'], ['Algiers', 'Algeria'],
  // UK
  ['London', 'UK'], ['Birmingham', 'UK'], ['Manchester', 'UK'],
  ['Bradford', 'UK'], ['Leeds', 'UK'], ['Glasgow', 'UK'],
  ['Edinburgh', 'UK'], ['Leicester', 'UK'],
  // Europe
  ['Paris', 'France'], ['Berlin', 'Germany'], ['Amsterdam', 'Netherlands'],
  ['Brussels', 'Belgium'], ['Oslo', 'Norway'], ['Stockholm', 'Sweden'],
  ['Copenhagen', 'Denmark'], ['Vienna', 'Austria'], ['Rome', 'Italy'],
  ['Madrid', 'Spain'], ['Barcelona', 'Spain'], ['Lisbon', 'Portugal'],
  ['Athens', 'Greece'], ['Zurich', 'Switzerland'],
  // North America
  ['New York', 'US'], ['Los Angeles', 'US'], ['Chicago', 'US'],
  ['Houston', 'US'], ['Dallas', 'US'], ['Detroit', 'US'],
  ['San Francisco', 'US'], ['Washington DC', 'US'], ['Philadelphia', 'US'],
  ['Toronto', 'Canada'], ['Montreal', 'Canada'], ['Vancouver', 'Canada'],
  ['Ottawa', 'Canada'], ['Calgary', 'Canada'],
  // Australia / NZ
  ['Sydney', 'Australia'], ['Melbourne', 'Australia'], ['Perth', 'Australia'],
  ['Auckland', 'New Zealand'],
  // Africa
  ['Lagos', 'Nigeria'], ['Nairobi', 'Kenya'], ['Johannesburg', 'South Africa'],
  ['Cape Town', 'South Africa'], ['Dar es Salaam', 'Tanzania'],
  // Central / South Asia
  ['Kabul', 'Afghanistan'], ['Tashkent', 'Uzbekistan'], ['Baku', 'Azerbaijan'],
  ['Colombo', 'Sri Lanka'], ['Kathmandu', 'Nepal'],
];

// ─── Initialisation ───────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(STORAGE_KEYS, (saved) => {
    STORAGE_KEYS.forEach((key) => {
      const el = document.getElementById(key);
      if (el && saved[key] != null) el.value = saved[key];
    });

    // Restore GPS toggle state
    if (saved.userGpsActive && saved.userLat && saved.userLng) {
      activateGpsToggle(saved.userLat, saved.userLng);
    }
  });

  document.getElementById('syncBtn').addEventListener('click', onSyncClick);
  document.getElementById('userGpsBtn').addEventListener('click', onGpsToggle);
  document.getElementById('originDetectBtn').addEventListener('click', onOriginDetectToggle);

  // Wire up autocomplete for city and country fields
  initAutocomplete('userCity', 'userCityList', 'userCountry');
  initAutocomplete('originCity', 'originCityList', 'originCountry');
  initCountryAutocomplete('userCountry', 'userCountryList');
  initCountryAutocomplete('originCountry', 'originCountryList');

  // Auto-detect origin from the active YouTube tab
  autoDetectOrigin();
});

// ─── GPS location pin toggle ──────────────────────────────────────────────────

let userGpsCoords = null; // { lat, lng } when GPS toggle is active

function onGpsToggle() {
  const btn = document.getElementById('userGpsBtn');
  if (btn.classList.contains('active')) {
    deactivateGpsToggle();
    return;
  }

  // Chrome extension popups can't use navigator.geolocation directly.
  // We request it via the content script running on the YouTube page.
  requestGeolocationViaTab();
}

async function requestGeolocationViaTab() {
  showStatus('Requesting location...', 'warning');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url || !tab.url.includes('youtube.com')) {
      showStatus('Open a YouTube page first so we can request location permission.', 'error');
      return;
    }

    // Ensure content script is injected
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    } catch { /* already injected */ }

    const result = await new Promise((resolve) => {
      chrome.tabs.sendMessage(tab.id, { action: 'getGeolocation' }, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          resolve({ error: 'Could not reach the page. Reload the YouTube tab and try again.' });
          return;
        }
        resolve(resp);
      });
    });

    if (result.error) {
      showStatus(result.error, 'error');
      return;
    }

    hideStatus();
    activateGpsToggle(result.lat, result.lng);
    chrome.storage.local.set({
      userGpsActive: true,
      userLat: result.lat,
      userLng: result.lng,
    });
  } catch {
    showStatus('Failed to get location. Please try again.', 'error');
  }
}

function activateGpsToggle(lat, lng) {
  const btn = document.getElementById('userGpsBtn');
  const cityInput    = document.getElementById('userCity');
  const countryInput = document.getElementById('userCountry');
  const cityLabel    = document.querySelector('label[for="userCity"]');
  const countryLabel = document.querySelector('label[for="userCountry"]');

  userGpsCoords = { lat, lng };
  btn.classList.add('active');
  btn.title = `Using GPS: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;

  cityInput.disabled = true;
  countryInput.disabled = true;
  cityInput.value = `${lat.toFixed(4)}`;
  countryInput.value = `${lng.toFixed(4)}`;
  cityLabel.textContent = 'Latitude';
  countryLabel.textContent = 'Longitude';
}

function deactivateGpsToggle() {
  const btn = document.getElementById('userGpsBtn');
  const cityInput    = document.getElementById('userCity');
  const countryInput = document.getElementById('userCountry');
  const cityLabel    = document.querySelector('label[for="userCity"]');
  const countryLabel = document.querySelector('label[for="userCountry"]');

  userGpsCoords = null;
  btn.classList.remove('active');
  btn.title = 'Use my current GPS location';

  cityInput.disabled = false;
  countryInput.disabled = false;
  cityInput.value = '';
  countryInput.value = '';
  cityLabel.textContent = 'City';
  countryLabel.textContent = 'Country';

  chrome.storage.local.set({ userGpsActive: false, userLat: null, userLng: null });
}

// ─── Origin stream detect toggle ──────────────────────────────────────────────

let originDetected = null; // { city, country } when auto-detected

function onOriginDetectToggle() {
  const btn = document.getElementById('originDetectBtn');
  if (btn.classList.contains('active')) {
    deactivateOriginDetect();
    return;
  }
  // Re-run detection
  autoDetectOrigin(true);
}

function activateOriginDetect(city, country) {
  const btn = document.getElementById('originDetectBtn');
  const cityInput    = document.getElementById('originCity');
  const countryInput = document.getElementById('originCountry');

  originDetected = { city, country };
  btn.classList.add('active');
  btn.title = `Auto-detected: ${city}, ${country}`;

  cityInput.value = city;
  countryInput.value = country;
  cityInput.disabled = true;
  countryInput.disabled = true;

  chrome.storage.local.set({ originDetectActive: true });
}

function deactivateOriginDetect() {
  const btn = document.getElementById('originDetectBtn');
  const cityInput    = document.getElementById('originCity');
  const countryInput = document.getElementById('originCountry');

  originDetected = null;
  btn.classList.remove('active');
  btn.title = 'Auto-detect from stream';

  cityInput.disabled = false;
  countryInput.disabled = false;

  chrome.storage.local.set({ originDetectActive: false });
}

// ─── Auto-detect origin from YouTube tab ──────────────────────────────────────

async function autoDetectOrigin(forceActivate = false) {
  const originCity    = document.getElementById('originCity');
  const originCountry = document.getElementById('originCountry');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url || !tab.url.includes('youtube.com')) return;

    // Inject content script if needed
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    } catch { /* already injected */ }

    const info = await new Promise((resolve) => {
      chrome.tabs.sendMessage(tab.id, { action: 'detectChannel' }, (resp) => {
        if (chrome.runtime.lastError || !resp) { resolve(null); return; }
        resolve(resp);
      });
    });

    if (!info) return;

    // Check all text fields for a channel match
    const combined = `${info.pageTitle} ${info.videoTitle} ${info.channelName}`;
    const match = detectOriginFromText(combined);

    if (match) {
      activateOriginDetect(match.city, match.country);
      showStatus(`Detected ${match.city}, ${match.country} from stream`, 'success');
    } else if (forceActivate) {
      showStatus('Could not detect a known channel from this stream.', 'warning');
    }
  } catch {
    // Silent — auto-detect is best-effort
  }
}

// ─── Autocomplete ─────────────────────────────────────────────────────────────

function initAutocomplete(inputId, listId, countryId) {
  const input   = document.getElementById(inputId);
  const list    = document.getElementById(listId);
  const country = document.getElementById(countryId);
  let activeIdx = -1;

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    activeIdx = -1;
    if (q.length === 0) { hideList(); return; }

    const matches = CITY_DB.filter(([city]) => city.toLowerCase().startsWith(q)).slice(0, 8);
    if (matches.length === 0) { hideList(); return; }

    list.innerHTML = '';
    matches.forEach(([city, ctry], i) => {
      const li = document.createElement('li');
      li.innerHTML = `${esc(city)}<span class="ac-country">${esc(ctry)}</span>`;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault(); // keep focus on input
        pick(city, ctry);
      });
      list.appendChild(li);
    });
    showList();
  });

  input.addEventListener('keydown', (e) => {
    const items = list.querySelectorAll('li');
    if (!items.length || list.classList.contains('hidden')) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, items.length - 1);
      updateActive(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, 0);
      updateActive(items);
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      const data = CITY_DB.filter(([c]) => c.toLowerCase().startsWith(input.value.trim().toLowerCase())).slice(0, 8);
      if (data[activeIdx]) pick(data[activeIdx][0], data[activeIdx][1]);
    } else if (e.key === 'Escape') {
      hideList();
    }
  });

  input.addEventListener('blur', () => {
    // Small delay so mousedown on list items fires first
    setTimeout(hideList, 120);
  });

  input.addEventListener('focus', () => {
    // Re-show if there's text and matches
    if (input.value.trim().length > 0) input.dispatchEvent(new Event('input'));
  });

  function pick(city, ctry) {
    input.value = city;
    country.value = ctry;
    hideList();
  }

  function showList() { list.classList.remove('hidden'); }
  function hideList() { list.classList.add('hidden'); activeIdx = -1; }

  function updateActive(items) {
    items.forEach((li, i) => li.classList.toggle('ac-active', i === activeIdx));
    if (items[activeIdx]) items[activeIdx].scrollIntoView({ block: 'nearest' });
  }
}

// ─── Country autocomplete ─────────────────────────────────────────────────────

const COUNTRY_LIST = [...new Set(CITY_DB.map(([, c]) => c))].sort();

function initCountryAutocomplete(inputId, listId) {
  const input = document.getElementById(inputId);
  const list  = document.getElementById(listId);
  let activeIdx = -1;

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    activeIdx = -1;
    if (q.length === 0) { hideList(); return; }

    const matches = COUNTRY_LIST.filter(c => c.toLowerCase().startsWith(q)).slice(0, 8);
    if (matches.length === 0) { hideList(); return; }

    list.innerHTML = '';
    matches.forEach((ctry) => {
      const li = document.createElement('li');
      li.textContent = ctry;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        pick(ctry);
      });
      list.appendChild(li);
    });
    showList();
  });

  input.addEventListener('keydown', (e) => {
    const items = list.querySelectorAll('li');
    if (!items.length || list.classList.contains('hidden')) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, items.length - 1);
      updateActive(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, 0);
      updateActive(items);
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      const data = COUNTRY_LIST.filter(c => c.toLowerCase().startsWith(input.value.trim().toLowerCase())).slice(0, 8);
      if (data[activeIdx]) pick(data[activeIdx]);
    } else if (e.key === 'Escape') {
      hideList();
    }
  });

  input.addEventListener('blur', () => setTimeout(hideList, 120));
  input.addEventListener('focus', () => {
    if (input.value.trim().length > 0) input.dispatchEvent(new Event('input'));
  });

  function pick(ctry) { input.value = ctry; hideList(); }
  function showList() { list.classList.remove('hidden'); }
  function hideList() { list.classList.add('hidden'); activeIdx = -1; }
  function updateActive(items) {
    items.forEach((li, i) => li.classList.toggle('ac-active', i === activeIdx));
    if (items[activeIdx]) items[activeIdx].scrollIntoView({ block: 'nearest' });
  }
}

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

// ─── Main handler ─────────────────────────────────────────────────────────────

async function onSyncClick() {
  const originCity  = document.getElementById('originCity').value.trim();
  const originCountry = document.getElementById('originCountry').value.trim();
  const method      = document.getElementById('calcMethod').value;

  let userLoc;  // { city, country } or { lat, lng }
  if (userGpsCoords) {
    userLoc = { lat: userGpsCoords.lat, lng: userGpsCoords.lng };
  } else {
    const userCity    = document.getElementById('userCity').value.trim();
    const userCountry = document.getElementById('userCountry').value.trim();
    if (!userCity || !userCountry) {
      showStatus('Please fill in your location or enable GPS.', 'error');
      return;
    }
    userLoc = { city: userCity, country: userCountry };
  }

  if (!originCity || !originCountry) {
    showStatus('Please fill in the stream origin location.', 'error');
    return;
  }

  const originLoc = { city: originCity, country: originCountry };

  // Save preferences
  chrome.storage.local.set({
    ...(userLoc.city ? { userCity: userLoc.city, userCountry: userLoc.country } : {}),
    originCity, originCountry, calcMethod: method,
  });

  setLoading(true);
  hideStatus();
  hideInfoPanel();

  try {
    const { seekSeconds, eventLabel, overlay } = await calculateSeekBack(userLoc, originLoc, method);
    await sendSeekToTab(seekSeconds, eventLabel, overlay);
  } catch (err) {
    showStatus(err.message, 'error');
  } finally {
    setLoading(false);
  }
}

// ─── Core calculation ─────────────────────────────────────────────────────────

/**
 * Returns the number of seconds to seek back on the live stream.
 *
 * The key identity:
 *   seek_back = T_user_next_event − T_origin_recent_event   (wall-clock ms → seconds)
 *
 * At any real time T, the stream position playing is (T − seek_back).
 * So at T = T_user_next_event the stream is showing content from T_origin_recent_event.
 */
async function calculateSeekBack(user, origin, method) {
  const now       = Date.now();
  const today     = new Date(now);
  const tomorrow  = new Date(now + 86400_000);
  const yesterday = new Date(now - 86400_000);

  // Fetch prayer times in parallel; we may not need all but they're cheap.
  const [userToday, userTomorrow, originToday, originYesterday] = await Promise.all([
    fetchPrayerTimes(user, today, method),
    fetchPrayerTimes(user, tomorrow, method),
    fetchPrayerTimes(origin, today, method),
    fetchPrayerTimes(origin, yesterday, method),
  ]);

  // ── Step 1: find user's next Ramadan event ──────────────────────────────────
  const userFajrToday    = prayerToMs(userToday,    'Fajr');
  const userMaghribToday = prayerToMs(userToday,    'Maghrib');
  const userFajrTomorrow = prayerToMs(userTomorrow, 'Fajr');

  let nextEventType;  // 'Fajr' | 'Maghrib'
  let nextEventMs;    // UTC ms of user's next event

  if (now < userFajrToday) {
    nextEventType = 'Fajr';
    nextEventMs   = userFajrToday;
  } else if (now < userMaghribToday) {
    nextEventType = 'Maghrib';
    nextEventMs   = userMaghribToday;
  } else {
    // Past Maghrib — next Ramadan event is tomorrow's Sehri (Fajr)
    nextEventType = 'Fajr';
    nextEventMs   = userFajrTomorrow;
  }

  const eventLabel = nextEventType === 'Fajr' ? 'Sehri (Fajr)' : 'Iftaar (Maghrib)';

  // ── Step 2: find origin's most recent occurrence of the same event ──────────
  const originEventToday     = prayerToMs(originToday,     nextEventType);
  const originEventYesterday = prayerToMs(originYesterday, nextEventType);

  let originRecentMs;
  if (originEventToday < now) {
    // It already happened today in origin city — use it
    originRecentMs = originEventToday;
  } else {
    // Not happened yet today in origin city — use yesterday's occurrence
    originRecentMs = originEventYesterday;
  }

  // ── Step 3: seek_back = T_user_next − T_origin_recent (always positive) ─────
  const seekMs      = nextEventMs - originRecentMs;
  const seekSeconds = Math.round(seekMs / 1000);

  // ── Step 4: populate info panel ────────────────────────────────────────────
  const userLabel   = user.city || `${user.lat.toFixed(2)}, ${user.lng.toFixed(2)}`;
  const originLabel = origin.city || `${origin.lat.toFixed(2)}, ${origin.lng.toFixed(2)}`;
  const userTimeLocal   = fmtLocalTime(nextEventMs, userToday.meta.timezone);
  const originTimeLocal = fmtLocalTime(originRecentMs, originToday.meta.timezone);

  document.getElementById('infoNextEvent').textContent  = eventLabel;
  document.getElementById('infoUserTime').textContent   = `${userTimeLocal} (${userLabel})`;
  document.getElementById('infoOriginTime').textContent = `${originTimeLocal} (${originLabel})`;
  document.getElementById('infoSeekBack').textContent   = formatDuration(seekSeconds);
  showInfoPanel();

  return {
    seekSeconds,
    eventLabel,
    overlay: {
      originLabel,
      userLabel,
      originTz: originToday.meta.timezone,
      userTz:   userToday.meta.timezone,
      seekSeconds,
    },
  };
}

// ─── Prayer time helpers ──────────────────────────────────────────────────────

/**
 * Fetch prayer times from aladhan.com.
 * loc can be { city, country } or { lat, lng }.
 * Returns the full data object ({ timings, date, meta }).
 */
async function fetchPrayerTimes(loc, date, method) {
  const unixSec = Math.floor(date.getTime() / 1000);
  let url;
  let label;

  if (loc.lat != null && loc.lng != null) {
    url = `${ALADHAN_BASE}/timings/${unixSec}` +
      `?latitude=${loc.lat}&longitude=${loc.lng}&method=${method}`;
    label = `${loc.lat.toFixed(2)}, ${loc.lng.toFixed(2)}`;
  } else {
    url = `${ALADHAN_BASE}/timingsByCity/${unixSec}` +
      `?city=${encodeURIComponent(loc.city)}` +
      `&country=${encodeURIComponent(loc.country)}` +
      `&method=${method}`;
    label = `${loc.city}, ${loc.country}`;
  }

  let resp;
  try {
    resp = await fetch(url);
  } catch {
    throw new Error(`Network error fetching prayer times for "${label}". Are you online?`);
  }

  const json = await resp.json();
  if (json.code !== 200) {
    throw new Error(`Could not find prayer times for "${label}". Check spelling.`);
  }
  return json.data;
}

/**
 * Convert a prayer entry from an aladhan data object to a UTC millisecond timestamp.
 *
 * aladhan returns:
 *   data.timings.Fajr        → "05:23" (local time, may include "(+01)" DST suffix)
 *   data.date.gregorian.date → "DD-MM-YYYY"
 *   data.meta.timezone       → IANA timezone string e.g. "Europe/London"
 */
function prayerToMs(data, prayerName) {
  const rawTime    = data.timings[prayerName];
  const dateStr    = data.date.gregorian.date;   // "DD-MM-YYYY"
  const timezone   = data.meta.timezone;

  // Strip any trailing timezone annotation aladhan might add, e.g. " (+01)"
  const timeStr = rawTime.replace(/\s*\(.*\)/, '').trim();  // "05:23"

  const [hours, minutes] = timeStr.split(':').map(Number);
  const [day, month, year] = dateStr.split('-').map(Number);

  // Convert local prayer time → UTC ms using the IANA timezone.
  return localToUTC(year, month, day, hours, minutes, timezone);
}

/**
 * Convert a local datetime in a named timezone to UTC milliseconds.
 *
 * Strategy: treat the local wall-clock components as UTC provisionally to get
 * an approximate UTC timestamp, then use Intl to find the true UTC offset at
 * that moment, and apply the correction.  One iteration is sufficient for all
 * practical cases (including DST boundaries).
 */
function localToUTC(year, month, day, hours, minutes, timezone) {
  // Provisional UTC (ignoring offset)
  const approxUtc = Date.UTC(year, month - 1, day, hours, minutes);

  // Compute offset (minutes, UTC+X positive) at the approximate UTC moment
  const offsetMins = tzOffsetMinutesAt(timezone, approxUtc);

  // True UTC = local − offset
  return Date.UTC(year, month - 1, day, hours, minutes) - offsetMins * 60_000;
}

/**
 * Return the UTC offset (minutes, positive = east of UTC) of a timezone at a
 * given UTC timestamp, using the Intl API.
 *
 * Method: format the UTC timestamp as if it were in the target timezone, then
 * subtract the resulting "wall clock interpreted as UTC" from the real UTC
 * timestamp.  The difference is the offset.
 */
function tzOffsetMinutesAt(timezone, utcMs) {
  const d = new Date(utcMs);

  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone:  timezone,
    year:      'numeric',
    month:     'numeric',
    day:       'numeric',
    hour:      'numeric',
    minute:    'numeric',
    second:    'numeric',
    hour12:    false,
  });

  const parts = {};
  fmt.formatToParts(d).forEach(({ type, value }) => {
    parts[type] = parseInt(value, 10);
  });

  // hour 24 → 0 (midnight edge case)
  const h = parts.hour === 24 ? 0 : parts.hour;

  const localAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, h, parts.minute, parts.second);

  return Math.round((localAsUtc - utcMs) / 60_000);
}

// ─── Communication with content script ───────────────────────────────────────

async function sendSeekToTab(seekSeconds, eventLabel, overlay) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab || !tab.url || !tab.url.includes('youtube.com')) {
    // Throw a user-friendly message; onSyncClick's catch will display it.
    throw new Error('No YouTube tab found. Open a YouTube live stream and try again.');
  }

  // Attempt to inject content script in case it hasn't loaded yet (e.g. on pages
  // that were open before the extension was installed).
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js'],
    });
  } catch {
    // Already injected — that's fine.
  }

  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tab.id, { action: 'seekBack', seconds: seekSeconds }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error('Could not reach the YouTube page. Please reload the tab and try again.'));
        return;
      }

      if (response.success) {
        // Send overlay data to content script
        chrome.tabs.sendMessage(tab.id, { action: 'showOverlay', ...overlay });
        showStatus(
          `Stream synced — rewound by ${formatDuration(seekSeconds)}. ` +
          `At your ${eventLabel} time the stream will show the origin city's event.`,
          'success'
        );
        resolve();
      } else if (response.dvrLimited) {
        const maxFmt  = formatDuration(response.maxAvailable);
        const needFmt = formatDuration(seekSeconds);
        showStatus(
          `The stream needs to rewind ${needFmt} but the DVR only goes back ${maxFmt}. ` +
          `Try a channel with a longer DVR window, or check back closer to your event time.`,
          'warning'
        );
        resolve();
      } else {
        reject(new Error(response.error || 'Unknown error seeking the video.'));
      }
    });
  });
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

function formatDuration(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;

  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  if (m > 0) {
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }
  return `${s}s`;
}

function fmtLocalTime(utcMs, timezone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone:     timezone,
    hour:         '2-digit',
    minute:       '2-digit',
    hour12:       true,
    weekday:      undefined,
    year:         undefined,
    month:        undefined,
    day:          undefined,
  }).format(new Date(utcMs));
}

// ─── UI helpers ───────────────────────────────────────────────────────────────

function setLoading(on) {
  const btn    = document.getElementById('syncBtn');
  const text   = document.getElementById('btnText');
  const loader = document.getElementById('btnLoader');

  btn.disabled = on;
  text.textContent = on ? 'Calculating...' : 'Calculate & Sync Stream';
  loader.classList.toggle('hidden', !on);
}

function showStatus(msg, type) {
  const el = document.getElementById('statusMsg');
  el.textContent = msg;
  el.className = `status-msg ${type}`;
}

function hideStatus() {
  document.getElementById('statusMsg').className = 'status-msg hidden';
}

function showInfoPanel() {
  document.getElementById('infoPanel').classList.remove('hidden');
}

function hideInfoPanel() {
  document.getElementById('infoPanel').classList.add('hidden');
}
