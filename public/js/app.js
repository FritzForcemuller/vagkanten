import { lookup, fetchPlace, fetchHealth, ApiError } from './api.js';
import { createStore } from './storage.js';
import { renderCard, el } from './card-view.js';
import { anchorLines, formatDateTimeSv, isWithinHours, speechTextFor } from './logic.js';
import { isSpeechSupported, prepareVoices, speak, stopSpeech } from './speech.js';
import { shareCard, downloadBlob, copyToClipboard, filenameForTitle } from './share.js';

const store = createStore();
const ACK_KEY = 'vagkanten.permissionAck';

const VIEW_IDS = {
  start: 'view-start',
  permission: 'view-permission',
  loading: 'view-loading',
  card: 'view-card',
  message: 'view-message',
  saved: 'view-saved',
  history: 'view-history',
  settings: 'view-settings',
  about: 'view-about'
};

const VIEW_FOCUS = {
  start: 'start-heading',
  permission: 'permission-heading',
  loading: 'loading-heading',
  message: 'message-heading',
  saved: 'saved-heading',
  history: 'history-heading-view',
  settings: 'settings-heading',
  about: 'about-heading'
};

const state = {
  view: null,
  requestId: 0,
  lookupAbort: null,
  current: null,
  driving: false,
  speechActive: false,
  speechToken: 0,
  lastPosition: null,
  confirmAction: null,
  sharePreviewUrl: null,
  sharePayload: null,
  deferredInstallPrompt: null,
  demoMode: false
};

const $ = (id) => document.getElementById(id);

let announceTimer = null;
function setLive(text) {
  const live = $('live');
  if (!live) return;
  live.textContent = '';
  if (announceTimer) clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    live.textContent = text;
  }, 40);
}

function showView(name, { focus = true } = {}) {
  for (const [key, id] of Object.entries(VIEW_IDS)) {
    const node = $(id);
    if (node) node.hidden = key !== name;
  }
  state.view = name;
  if (name !== 'card') state.driving = false;
  document.documentElement.classList.toggle('driving', name === 'card' && state.driving);
  if (focus) {
    const targetId = VIEW_FOCUS[name];
    const target = targetId ? $(targetId) : null;
    target?.focus();
  }
}

function stopSpeechForNavigation() {
  state.speechToken++;
  state.speechActive = false;
  if (isSpeechSupported()) stopSpeech();
}

function rememberPermissionAck() {
  try {
    sessionStorage.setItem(ACK_KEY, '1');
  } catch {
    // ignorera
  }
}

function hasPermissionAck() {
  try {
    return sessionStorage.getItem(ACK_KEY) === '1';
  } catch {
    return false;
  }
}

function clearPermissionAck() {
  try {
    sessionStorage.removeItem(ACK_KEY);
  } catch {
    // ignorera
  }
}

async function getPermissionState() {
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      return status.state;
    }
  } catch {
    // ignorera – vissa webbläsare saknar stöd
  }
  return 'unknown';
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(Object.assign(new Error('Plats stöds inte'), { code: 0 }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

// ---------- Start ----------
function refreshStart() {
  const last = store.getLastCard();
  const lastNode = $('start-last');
  if (last && isWithinHours(last.cachedAt, 24)) {
    lastNode.hidden = false;
    lastNode.replaceChildren(
      el('button', { type: 'button', class: 'link-button', 'data-action': 'open-last' }, [`Senast: ${last.card.title} ›`])
    );
  } else {
    lastNode.hidden = true;
    lastNode.replaceChildren();
  }
  const saved = store.getSaved().length;
  $('saved-counter').textContent =
    saved > 0 ? `Du har sparat ${saved} ${saved === 1 ? 'plats' : 'platser'}.` : '';
}

function goStart(note = '') {
  stopSpeechForNavigation();
  state.requestId++;
  state.lookupAbort?.abort();
  state.lookupAbort = null;
  state.driving = false;
  document.documentElement.classList.remove('driving');
  const noteNode = $('start-note');
  noteNode.hidden = !note;
  noteNode.textContent = note || '';
  refreshStart();
  showView('start');
}

// ---------- Besked ----------
function showMessage({ heading = 'Besked', text = '', actions = [] } = {}) {
  stopSpeechForNavigation();
  state.driving = false;
  document.documentElement.classList.remove('driving');
  $('message-heading').textContent = heading;
  $('message-text').textContent = text;
  const box = $('message-actions');
  box.replaceChildren();
  for (const action of actions) {
    const button = el('button', {
      type: 'button',
      class: `btn${action.primary ? ' btn-primary' : ''}${action.danger ? ' btn-danger' : ''}`,
      text: action.label
    });
    button.addEventListener('click', () => {
      try {
        action.onClick?.();
      } catch (err) {
        console.error(err);
      }
    });
    box.append(button);
  }
  showView('message');
  setLive(`${heading}. ${text}`);
}

function showPermissionDenied() {
  showMessage({
    heading: 'Platsåtkomst nekad',
    text:
      'Vägkanten behöver din plats för att svara. Tillåt plats för den här sidan i webbläsarens inställningar – till exempel via plats- eller låsikonen i adressfältet – och försök igen.',
    actions: [
      { label: 'FÖRSÖK IGEN', primary: true, onClick: () => handleAsk() },
      { label: 'TILLBAKA', onClick: () => goStart() }
    ]
  });
}

// ---------- Kortvisning ----------
function renderAndShowCard({ scroll = false, focusSelector = null } = {}) {
  const cur = state.current;
  if (!cur || !cur.card) return;
  const selectedId = cur.card?.id?.startsWith('page:') ? cur.card.id.slice(5) : null;
  renderCard($('card-host'), {
    card: cur.card,
    anchor: cur.anchor,
    anchorSource: cur.anchorSource,
    candidates: cur.candidates || [],
    showCandidates: !!cur.showCandidates,
    selectedId,
    expanded: !!cur.expanded,
    isSaved: store.isSaved(cur.card.id),
    notice: cur.notice || null,
    retryLookup: !!cur.retryLookup,
    driving: state.driving,
    failedSources: cur.failedSources || [],
    inlineError: cur.inlineError || null,
    speechSupported: isSpeechSupported(),
    speechActive: state.speechActive
  });
  if (state.view !== 'card') {
    showView('card', { focus: false });
  } else {
    document.documentElement.classList.toggle('driving', state.driving);
  }
  if (scroll) window.scrollTo(0, 0);
  const host = $('card-host');
  const target = (focusSelector && host.querySelector(focusSelector)) || host.querySelector('#card-title');
  target?.focus({ preventScroll: true });
}

function showCachedCard(entry, { notice = null, retry = false } = {}) {
  if (!entry || !entry.card) return;
  stopSpeechForNavigation();
  const timestamp = formatDateTimeSv(entry.cachedAt || entry.card.meta?.fetchedAt || Date.now());
  state.current = {
    card: entry.card,
    anchor: entry.anchor || null,
    anchorSource: entry.anchorSource || null,
    candidates: [],
    showCandidates: false,
    expanded: false,
    notice: notice || `Visas från cachen, kan vara inaktuellt – senast uppdaterad ${timestamp}.`,
    retryLookup: !!retry,
    failedSources: [],
    demo: !!entry.demo,
    inlineError: null
  };
  state.driving = false;
  state.speechActive = false;
  renderAndShowCard({ scroll: true });
  setLive('Visar ett sparat kort.');
}

async function handleOfflineFallback({ lat, lon }) {
  const cached = store.findCachedNear(lat, lon, 25);
  if (cached) {
    const timestamp = formatDateTimeSv(cached.cachedAt || cached.card?.meta?.fetchedAt || Date.now());
    showCachedCard(cached, {
      notice: `Ingen täckning – visar ett sparat kort. Visas från cachen, kan vara inaktuellt – senast uppdaterad ${timestamp}.`,
      retry: true
    });
    return;
  }
  const last = store.getLastCard();
  const actions = [{ label: 'FÖRSÖK IGEN', primary: true, onClick: () => startLookup() }];
  if (last) {
    actions.push({
      label: 'VISA SENAST VISADE KORTET',
      onClick: () => {
        showCachedCard(last, {
          notice: `Ingen täckning – visar det senast visade kortet från cachen. Kan vara inaktuellt – senast uppdaterad ${formatDateTimeSv(last.cachedAt)}.`,
          retry: true
        });
      }
    });
  }
  actions.push({ label: 'TILLBAKA', onClick: () => goStart() });
  showMessage({
    heading: 'Ingen täckning',
    text: 'Vi kunde inte nå servern och hittade inget sparat kort för den här platsen. Kontrollera din täckning och försök igen.',
    actions
  });
}

// ---------- Uppslag ----------
function handleLookupResponse(data, { lat, lon, speedKmh }) {
  if (!data || typeof data !== 'object') {
    showMessage({
      heading: 'Kunde inte hämta platsen',
      text: 'Ogiltigt svar från servern. Försök igen.',
      actions: [
        { label: 'FÖRSÖK IGEN', primary: true, onClick: () => startLookup() },
        { label: 'TILLBAKA', onClick: () => goStart() }
      ]
    });
    return;
  }

  if (data.selection === 'unsupported') {
    showMessage({
      heading: 'Utanför området',
      text: data.message || 'Vägkanten täcker Sverige och Åland.',
      actions: [{ label: 'TILLBAKA', onClick: () => goStart() }]
    });
    return;
  }

  if (!data.card) {
    showMessage({
      heading: 'Kunde inte hämta platsen',
      text: data.message || 'Kunde inte hämta någon platsinformation just nu. Försök igen.',
      actions: [
        { label: 'FÖRSÖK IGEN', primary: true, onClick: () => startLookup() },
        { label: 'TILLBAKA', onClick: () => goStart() }
      ]
    });
    return;
  }

  const failedSources = Array.isArray(data.meta?.failedSources) ? data.meta.failedSources : [];
  const notice = failedSources.length > 0 ? 'En del uppgifter kunde inte hämtas just nu.' : null;
  const current = {
    card: data.card,
    anchor: data.anchor || null,
    anchorSource: data.anchorSource || null,
    candidates: Array.isArray(data.candidates) ? data.candidates : [],
    showCandidates: !!data.showCandidates,
    expanded: false,
    notice,
    retryLookup: false,
    failedSources,
    demo: !!data.meta?.demo,
    inlineError: null,
    chipBusy: false
  };

  const demo = !!data.meta?.demo;
  store.cacheLookup({ card: current.card, anchor: current.anchor, anchorSource: current.anchorSource, lat, lon, demo });
  store.setLastCard({ card: current.card, anchor: current.anchor, anchorSource: current.anchorSource, demo });
  store.addHistory({ card: current.card, anchor: current.anchor, anchorSource: current.anchorSource, demo });
  refreshStart();

  state.current = current;
  state.speechActive = false;
  state.speechToken++;
  state.driving = Number.isFinite(speedKmh) && speedKmh > 20;
  renderAndShowCard({ scroll: true });
  if (state.driving) setLive('Körläge aktiverat.');
  else setLive(`Platskort: ${current.card.title}.`);
}

async function startLookup() {
  const requestId = ++state.requestId;
  state.lookupAbort?.abort();
  state.lookupAbort = null;
  stopSpeechForNavigation();
  state.driving = false;
  state.speechActive = false;
  const note = $('start-note');
  note.hidden = true;
  note.textContent = '';
  showView('loading');
  $('loading-text').textContent = 'Söker efter platsen…';

  try {
    const position = await getPosition();
    if (requestId !== state.requestId) return;
    rememberPermissionAck();

    const coords = position.coords;
    const lat = coords.latitude;
    const lon = coords.longitude;
    const accuracyM = Number.isFinite(coords.accuracy) ? coords.accuracy : null;
    const speedMps = Number.isFinite(coords.speed) ? coords.speed : null;
    const speedKmh = speedMps != null && speedMps >= 0 ? speedMps * 3.6 : null;
    const heading = Number.isFinite(coords.heading) ? coords.heading : null;
    state.lastPosition = { lat, lon, accuracyM, speedKmh, heading };

    if (typeof navigator.onLine === 'boolean' && navigator.onLine === false) {
      if (requestId !== state.requestId) return;
      await handleOfflineFallback({ lat, lon });
      return;
    }

    const controller = new AbortController();
    state.lookupAbort = controller;
    let data;
    try {
      data = await lookup({ lat, lon, accuracy: accuracyM, speed: speedKmh, heading }, { signal: controller.signal });
    } catch (err) {
      if (requestId !== state.requestId) return;
      if (err instanceof ApiError && (err.code === 'network' || err.code === 'timeout' || err.status >= 500)) {
        await handleOfflineFallback({ lat, lon });
        return;
      }
      const message = err instanceof ApiError ? err.message : 'Något gick fel. Försök igen.';
      showMessage({
        heading: 'Kunde inte hämta platsen',
        text: message,
        actions: [
          { label: 'FÖRSÖK IGEN', primary: true, onClick: () => startLookup() },
          { label: 'TILLBAKA', onClick: () => goStart() }
        ]
      });
      return;
    } finally {
      if (state.lookupAbort === controller) state.lookupAbort = null;
    }

    if (requestId !== state.requestId) return;
    handleLookupResponse(data, { lat, lon, speedKmh });
  } catch (error) {
    if (requestId !== state.requestId) return;
    if (error && error.code === 1) {
      clearPermissionAck();
      showPermissionDenied();
      return;
    }
    if (error && error.code === 2) {
      showMessage({
        heading: 'Kunde inte bestämma din position',
        text: 'Platsen kunde inte fastställas just nu. Gå utomhus eller försök igen.',
        actions: [
          { label: 'FÖRSÖK IGEN', primary: true, onClick: () => startLookupSafe() },
          { label: 'TILLBAKA', onClick: () => goStart() }
        ]
      });
      return;
    }
    if (error && error.code === 3) {
      showMessage({
        heading: 'Det tog för lång tid',
        text: 'Det tog för lång tid att hämta din position. Försök igen.',
        actions: [
          { label: 'FÖRSÖK IGEN', primary: true, onClick: () => startLookup() },
          { label: 'TILLBAKA', onClick: () => goStart() }
        ]
      });
      return;
    }
    showMessage({
      heading: 'Något gick fel',
      text: 'Kunde inte hämta din plats. Försök igen.',
      actions: [
        { label: 'FÖRSÖK IGEN', primary: true, onClick: () => startLookup() },
        { label: 'TILLBAKA', onClick: () => goStart() }
      ]
    });
  }
}

function startLookupSafe() {
  startLookup();
}

async function handleAsk() {
  const note = $('start-note');
  note.hidden = true;
  note.textContent = '';
  if (!('geolocation' in navigator)) {
    showMessage({
      heading: 'Plats stöds inte',
      text: 'Den här webbläsaren saknar stöd för plats. Prova en annan webbläsare.',
      actions: [{ label: 'TILLBAKA', onClick: () => goStart() }]
    });
    return;
  }
  const permission = await getPermissionState();
  if (permission === 'granted') {
    startLookup();
    return;
  }
  if (permission === 'denied') {
    showPermissionDenied();
    return;
  }
  if (hasPermissionAck()) {
    startLookup();
    return;
  }
  showView('permission');
}

// ---------- Kortinteraktioner ----------
async function handleChipClick(chipEl) {
  const cur = state.current;
  if (!cur || !cur.card) return;
  const chipId = chipEl.getAttribute('data-chip-id');
  if (!chipId) return;
  if (cur.card.id === `page:${chipId}`) {
    chipEl.focus();
    return;
  }
  if (cur.chipBusy) return;
  cur.chipBusy = true;
  cur.inlineError = null;
  stopSpeechForNavigation();

  try {
    const data = await fetchPlace(chipId);
    if (!data || !data.card) throw new ApiError('Platsen hittades inte.', { code: 'not_found' });
    if (state.current !== cur || state.view !== 'card') return;

    const failedSources = Array.isArray(data.meta?.failedSources) ? data.meta.failedSources : [];
    cur.card = data.card;
    cur.expanded = false;
    cur.failedSources = failedSources;
    cur.notice = failedSources.length > 0 ? 'En del uppgifter kunde inte hämtas just nu.' : null;
    cur.retryLookup = false;
    cur.inlineError = null;

    const demo = !!data.meta?.demo || !!cur.demo;
    if (state.lastPosition && Number.isFinite(state.lastPosition.lat) && Number.isFinite(state.lastPosition.lon)) {
      store.cacheLookup({
        card: cur.card,
        anchor: cur.anchor,
        anchorSource: cur.anchorSource,
        lat: state.lastPosition.lat,
        lon: state.lastPosition.lon,
        demo
      });
    }
    store.setLastCard({ card: cur.card, anchor: cur.anchor, anchorSource: cur.anchorSource, demo });
    store.addHistory({ card: cur.card, anchor: cur.anchor, anchorSource: cur.anchorSource, demo });
    refreshStart();
    renderAndShowCard({ focusSelector: `[data-chip-id="${chipId}"]` });
    setLive(`Visar ${cur.card.title}.`);
  } catch (error) {
    if (state.current !== cur) return;
    cur.inlineError = error instanceof ApiError ? error.message : 'Kunde inte hämta platsen just nu. Försök igen.';
    renderAndShowCard({ focusSelector: `[data-chip-id="${chipId}"]` });
    setLive(cur.inlineError);
  } finally {
    cur.chipBusy = false;
  }
}

function handleToggleSave() {
  const cur = state.current;
  if (!cur || !cur.card) return;
  if (store.isSaved(cur.card.id)) {
    openConfirm({
      heading: 'Ta bort sparad plats?',
      text: `Vill du ta bort ”${cur.card.title}” från sparade platser?`,
      okLabel: 'JA, TA BORT',
      onConfirm: () => {
        store.removeSaved(cur.card.id);
        refreshStart();
        if (state.current === cur && state.view === 'card') {
          renderAndShowCard({ focusSelector: '[data-action="toggle-save"]' });
        }
        setLive('Platsen togs bort från sparade.');
      }
    });
    return;
  }
  store.savePlace({ card: cur.card, anchor: cur.anchor, anchorSource: cur.anchorSource, demo: cur.demo });
  refreshStart();
  renderAndShowCard({ focusSelector: '[data-action="toggle-save"]' });
  setLive('Platsen sparades.');
}

function handleToggleMore() {
  const cur = state.current;
  if (!cur) return;
  stopSpeechForNavigation();
  cur.expanded = !cur.expanded;
  renderAndShowCard({ focusSelector: '[data-action="toggle-more"]' });
}

function handleSpeak() {
  const cur = state.current;
  if (!cur) return;
  if (!isSpeechSupported()) {
    setLive('Uppläsning stöds inte i den här webbläsaren.');
    return;
  }
  if (state.speechActive) {
    stopSpeechForNavigation();
    renderAndShowCard({ focusSelector: '[data-action="speak"]' });
    setLive('Uppläsning stoppad.');
    return;
  }
  const text = speechTextFor({ card: cur.card, anchor: cur.anchor, expanded: !!cur.expanded });
  if (!text) return;
  const token = ++state.speechToken;
  state.speechActive = true;
  renderAndShowCard({ focusSelector: '[data-action="speak"]' });
  const started = speak(text, {
    onEnd: () => {
      if (state.speechToken !== token) return;
      state.speechActive = false;
      if (state.view === 'card' && state.current) {
        renderAndShowCard({ focusSelector: '[data-action="speak"]' });
      }
    }
  });
  if (!started) {
    state.speechActive = false;
    renderAndShowCard({ focusSelector: '[data-action="speak"]' });
    setLive('Uppläsning stöds inte i den här webbläsaren.');
  }
}

function handleEnterDriving() {
  stopSpeechForNavigation();
  state.driving = true;
  renderAndShowCard({ focusSelector: '[data-action="speak"]' });
  setLive('Körläge aktiverat.');
}

function handleExitDriving() {
  state.driving = false;
  document.documentElement.classList.remove('driving');
  renderAndShowCard({ focusSelector: '[data-action="enter-driving"]' });
  setLive('Körläge avslutat.');
}

// ---------- Delning ----------
async function handleShare() {
  const cur = state.current;
  if (!cur || state.driving) return;
  try {
    const payload = await shareCard({ card: cur.card, anchor: cur.anchor, anchorSource: cur.anchorSource });
    if (payload.shared || payload.aborted) return;
    openShareDialog(payload);
  } catch {
    setLive('Kunde inte skapa delningen. Försök igen.');
  }
}

function openShareDialog(payload) {
  state.sharePayload = payload;
  const dialog = $('share-dialog');
  const img = $('share-preview');
  if (state.sharePreviewUrl) {
    URL.revokeObjectURL(state.sharePreviewUrl);
    state.sharePreviewUrl = null;
  }
  if (payload.blob) {
    const url = URL.createObjectURL(payload.blob);
    state.sharePreviewUrl = url;
    img.src = url;
    img.alt = `Förhandsvisning av platskortet för ${payload.title || 'platsen'}`;
    img.hidden = false;
    $('share-download').disabled = false;
  } else {
    img.hidden = true;
    img.removeAttribute('src');
    img.alt = '';
    $('share-download').disabled = true;
  }
  $('share-text').value = payload.text || '';
  $('share-status').textContent = '';
  if (!dialog.open) dialog.showModal();
  $('share-heading').focus();
}

function handleShareDownload() {
  const payload = state.sharePayload;
  if (!payload?.blob) return;
  const ok = downloadBlob(payload.blob, filenameForTitle(payload.title));
  const message = ok ? 'Bilden har laddats ner.' : 'Kunde inte ladda ner bilden.';
  $('share-status').textContent = message;
  setLive(message);
}

async function handleShareCopy() {
  const textarea = $('share-text');
  const text = textarea.value;
  let ok = await copyToClipboard(text);
  if (!ok) {
    try {
      textarea.focus();
      textarea.select();
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
  }
  const message = ok ? 'Texten kopierad.' : 'Kunde inte kopiera automatiskt. Markera texten och kopiera manuellt.';
  $('share-status').textContent = message;
  setLive(message);
}

// ---------- Bekräftelsedialog ----------
function openConfirm({ heading = 'Bekräfta', text = '', okLabel = 'JA, TA BORT', cancelLabel = 'AVBRYT', onConfirm }) {
  state.confirmAction = onConfirm || null;
  $('confirm-heading').textContent = heading;
  $('confirm-text').textContent = text;
  $('confirm-ok').textContent = okLabel;
  $('confirm-cancel').textContent = cancelLabel;
  const dialog = $('confirm-dialog');
  if (!dialog.open) dialog.showModal();
  $('confirm-cancel').focus();
}

// ---------- Sparade ----------
function renderSavedView() {
  const list = store.getSaved();
  const ul = $('saved-list');
  ul.replaceChildren();
  $('saved-empty').hidden = list.length > 0;
  $('saved-count').textContent =
    list.length > 0 ? `Du har sparat ${list.length} ${list.length === 1 ? 'plats' : 'platser'}.` : '';
  for (const entry of list) {
    const a = anchorLines(entry.anchor);
    const meta = [a.line1, a.line2, entry.savedAt ? `Sparad ${formatDateTimeSv(entry.savedAt)}` : null].filter(Boolean).join(' · ');
    const openBtn = el('button', { type: 'button', class: 'place-open', 'data-open-saved-id': entry.card.id }, [
      el('span', { class: 'place-title', text: entry.card.title }),
      el('span', { class: 'place-meta', text: meta })
    ]);
    const deleteBtn = el('button', {
      type: 'button',
      class: 'btn btn-small btn-danger',
      'data-delete-saved-id': entry.card.id,
      text: 'TA BORT'
    });
    ul.append(el('li', { class: 'place-item' }, [openBtn, deleteBtn]));
  }
}

function openSavedView() {
  stopSpeechForNavigation();
  state.driving = false;
  renderSavedView();
  showView('saved');
}

// ---------- Historik ----------
function renderHistoryView() {
  const list = store.getHistory();
  const ol = $('history-list');
  ol.replaceChildren();
  $('history-empty').hidden = list.length > 0;
  $('btn-clear-history').disabled = list.length === 0;
  for (const entry of list) {
    const a = anchorLines(entry.anchor);
    const meta = [a.line1, formatDateTimeSv(entry.timestamp)].filter(Boolean).join(' · ');
    const openBtn = el('button', { type: 'button', class: 'place-open', 'data-open-history-id': entry.id }, [
      el('span', { class: 'place-title', text: entry.card.title }),
      el('span', { class: 'place-meta', text: meta })
    ]);
    ol.append(el('li', { class: 'place-item' }, [openBtn]));
  }
}

function openHistoryView() {
  stopSpeechForNavigation();
  state.driving = false;
  renderHistoryView();
  showView('history');
}

function handleClearHistory() {
  openConfirm({
    heading: 'Radera historiken?',
    text: 'All historik i den här webbläsaren tas bort. Sparade platser påverkas inte.',
    okLabel: 'JA, RADERA',
    onConfirm: () => {
      store.clearHistory();
      renderHistoryView();
      if (state.view === 'history') $('history-heading-view')?.focus();
      setLive('Historiken raderades.');
    }
  });
}

// ---------- Inställningar ----------
async function updatePermissionStatus() {
  const status = await getPermissionState();
  const text =
    status === 'granted'
      ? 'Plats: Tillåten för den här sidan.'
      : status === 'denied'
        ? 'Plats: Nekad för den här sidan. Ändra i webbläsarens inställningar.'
        : status === 'prompt'
          ? 'Plats: Webbläsaren frågar första gången du trycker på ”Var är jag?”.'
          : 'Plats: Platsen används bara när sidan är öppen.';
  const node = $('permission-status');
  if (node) node.textContent = text;
}

function refreshSettingsView() {
  const settings = store.getSettings();
  const historyBtn = $('btn-toggle-history');
  historyBtn.setAttribute('aria-pressed', settings.historyEnabled ? 'true' : 'false');
  historyBtn.textContent = `HISTORIK: ${settings.historyEnabled ? 'PÅ' : 'AV'}`;

  const speech = isSpeechSupported();
  $('tts-status').textContent = speech
    ? 'Webbläsaren kan läsa upp kortet på svenska. Knappen ”Läs upp” visas på platskortet.'
    : 'Den här webbläsaren saknar stöd för uppläsning. Knappen ”Läs upp” visas då inte på kortet.';
  $('btn-test-speech').hidden = !speech;

  const standalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches === true || navigator.standalone === true;
  $('btn-install').hidden = !(state.deferredInstallPrompt && !standalone);
  if (standalone) {
    $('install-text').textContent = 'Du använder redan Vägkanten från hemskärmen.';
    $('install-help').hidden = true;
  } else {
    $('install-text').textContent = state.deferredInstallPrompt
      ? 'Du kan lägga till Vägkanten på hemskärmen. Det är valfritt och kräver ingen appbutik.'
      : 'Du kan lägga till Vägkanten på hemskärmen – det är valfritt och kräver ingen appbutik.';
    $('install-help').hidden = false;
  }
  updatePermissionStatus();
}

function openSettingsView() {
  stopSpeechForNavigation();
  state.driving = false;
  refreshSettingsView();
  showView('settings');
}

function handleToggleHistory() {
  const settings = store.getSettings();
  const next = store.updateSettings({ historyEnabled: !settings.historyEnabled });
  refreshSettingsView();
  setLive(next.historyEnabled ? 'Historik på.' : 'Historik av.');
}

function handleTestSpeech() {
  if (!isSpeechSupported()) return;
  stopSpeech();
  const started = speak('Uppläsning fungerar. Vägkanten är redo.');
  setLive(started ? 'Testar rösten.' : 'Uppläsning stöds inte i den här webbläsaren.');
}

async function handleInstallClick() {
  const promptEvent = state.deferredInstallPrompt;
  if (!promptEvent) return;
  state.deferredInstallPrompt = null;
  try {
    await promptEvent.prompt();
    await promptEvent.userChoice;
  } catch {
    // ignorera
  }
  if (state.view === 'settings') refreshSettingsView();
}

function handleDeleteAll() {
  openConfirm({
    heading: 'Radera all data?',
    text: 'Sparade platser, historik och cachade kort tas bort från den här webbläsaren. Det går inte att ångra.',
    okLabel: 'JA, RADERA ALLT',
    onConfirm: () => {
      stopSpeechForNavigation();
      store.clearAll();
      clearPermissionAck();
      state.current = null;
      state.lastPosition = null;
      state.driving = false;
      document.documentElement.classList.remove('driving');
      goStart('All data raderades från den här webbläsaren.');
      setLive('All data raderades.');
    }
  });
}

// ---------- Övriga vyer ----------
function openAboutView() {
  stopSpeechForNavigation();
  state.driving = false;
  showView('about');
}

// ---------- Klickhantering ----------
function handleDocumentClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const actionEl = target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.getAttribute('data-action');
    switch (action) {
      case 'open-saved':
        openSavedView();
        break;
      case 'open-history':
        openHistoryView();
        break;
      case 'open-settings':
        openSettingsView();
        break;
      case 'open-about':
        openAboutView();
        break;
      case 'back-to-start':
        goStart();
        break;
      case 'permission-decline':
        goStart('Ingen plats vald. Tryck på ”Var är jag?” när du vill försöka igen.');
        break;
      case 'retry-lookup':
        startLookup();
        break;
      case 'toggle-more':
        handleToggleMore();
        break;
      case 'speak':
        handleSpeak();
        break;
      case 'toggle-save':
        handleToggleSave();
        break;
      case 'share':
        handleShare();
        break;
      case 'enter-driving':
        handleEnterDriving();
        break;
      case 'exit-driving':
        handleExitDriving();
        break;
      case 'open-last': {
        const last = store.getLastCard();
        if (last) {
          showCachedCard(last, {
            notice: `Visas från enheten (cachen) – kan vara inaktuellt – senast uppdaterad ${formatDateTimeSv(last.cachedAt)}.`,
            retry: false
          });
        }
        break;
      }
      default:
        break;
    }
    return;
  }

  const chip = target.closest('[data-chip-id]');
  if (chip) {
    handleChipClick(chip);
    return;
  }

  const savedOpen = target.closest('[data-open-saved-id]');
  if (savedOpen) {
    const id = savedOpen.getAttribute('data-open-saved-id');
    const entry = store.getSaved().find((item) => item.card.id === id);
    if (entry) {
      showCachedCard(entry, {
        notice: `Sparat kort – hämtat ${formatDateTimeSv(entry.card.meta?.fetchedAt || entry.savedAt)}.`,
        retry: false
      });
    }
    return;
  }

  const savedDelete = target.closest('[data-delete-saved-id]');
  if (savedDelete) {
    const id = savedDelete.getAttribute('data-delete-saved-id');
    const entry = store.getSaved().find((item) => item.card.id === id);
    if (!entry) return;
    openConfirm({
      heading: 'Ta bort sparad plats?',
      text: `Vill du ta bort ”${entry.card.title}” från sparade platser?`,
      okLabel: 'JA, TA BORT',
      onConfirm: () => {
        store.removeSaved(id);
        renderSavedView();
        refreshStart();
        if (state.view === 'saved') $('saved-heading')?.focus();
        setLive('Platsen togs bort från sparade.');
      }
    });
    return;
  }

  const historyOpen = target.closest('[data-open-history-id]');
  if (historyOpen) {
    const id = historyOpen.getAttribute('data-open-history-id');
    const entry = store.getHistory().find((item) => item.id === id);
    if (entry) {
      showCachedCard(entry, {
        notice: `Sparat kort från historiken – hämtat ${formatDateTimeSv(entry.timestamp)}.`,
        retry: false
      });
    }
  }
}

// ---------- Statiska händelser ----------
function bindStaticListeners() {
  document.addEventListener('click', handleDocumentClick);

  $('btn-ask').addEventListener('click', () => handleAsk());
  $('btn-allow').addEventListener('click', () => startLookup());
  $('btn-cancel-loading').addEventListener('click', () => {
    state.requestId++;
    state.lookupAbort?.abort();
    state.lookupAbort = null;
    stopSpeechForNavigation();
    goStart('Avbrutet. Tryck på ”Var är jag?” när du vill försöka igen.');
  });

  $('btn-toggle-history').addEventListener('click', handleToggleHistory);
  $('btn-test-speech').addEventListener('click', handleTestSpeech);
  $('btn-install').addEventListener('click', handleInstallClick);
  $('btn-delete-all').addEventListener('click', handleDeleteAll);
  $('btn-clear-history').addEventListener('click', handleClearHistory);

  $('confirm-ok').addEventListener('click', () => {
    const fn = state.confirmAction;
    state.confirmAction = null;
    const dialog = $('confirm-dialog');
    if (dialog.open) dialog.close();
    try {
      fn?.();
    } catch (err) {
      console.error(err);
    }
  });
  $('confirm-cancel').addEventListener('click', () => {
    state.confirmAction = null;
    const dialog = $('confirm-dialog');
    if (dialog.open) dialog.close();
  });
  $('confirm-dialog').addEventListener('close', () => {
    state.confirmAction = null;
  });

  $('share-download').addEventListener('click', handleShareDownload);
  $('share-copy').addEventListener('click', handleShareCopy);
  $('share-close').addEventListener('click', () => $('share-dialog').close());
  $('share-dialog').addEventListener('close', () => {
    if (state.sharePreviewUrl) {
      URL.revokeObjectURL(state.sharePreviewUrl);
      state.sharePreviewUrl = null;
    }
    state.sharePayload = null;
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.deferredInstallPrompt = event;
    if (state.view === 'settings') refreshSettingsView();
  });
  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    setLive('Vägkanten lades till på hemskärmen.');
    if (state.view === 'settings') refreshSettingsView();
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker är en förbättring; appen fungerar ändå.
    });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

function init() {
  bindStaticListeners();
  registerServiceWorker();
  prepareVoices();
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', prepareVoices);
    } catch {
      // ignorera
    }
  }

  fetchHealth().then((health) => {
    if (health?.demo) {
      state.demoMode = true;
      const banner = $('demo-banner');
      if (banner) banner.hidden = false;
    }
  });

  const last = store.getLastCard();
  if (last && isWithinHours(last.cachedAt, 24)) {
    showCachedCard(last, {
      notice: `Visas från enheten (cachen) – kan vara inaktuellt – senast uppdaterad ${formatDateTimeSv(last.cachedAt)}.`,
      retry: false
    });
  } else {
    refreshStart();
    showView('start');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
