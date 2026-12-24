export class ApiError extends Error {
  constructor(message, { code = 'unknown', status = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function requestJson(url, { timeoutMs = 12000, signal } = {}) {
  const own = new AbortController();
  const timer = setTimeout(() => own.abort(), timeoutMs);
  const combined = signal ? AbortSignal.any([signal, own.signal]) : own.signal;
  try {
    let response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        cache: 'no-store',
        signal: combined
      });
    } catch (err) {
      if (signal?.aborted) throw new ApiError('Avbrutet.', { code: 'aborted' });
      if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
        throw new ApiError('Det tog för lång tid. Försök igen.', { code: 'timeout' });
      }
      throw new ApiError('Kunde inte nå servern. Kontrollera din täckning.', { code: 'network' });
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      const message = data?.error?.message || 'Något gick fel. Försök igen.';
      throw new ApiError(message, { code: data?.error?.code || 'http_error', status: response.status });
    }
    if (!data || typeof data !== 'object') {
      throw new ApiError('Ogiltigt svar från servern. Försök igen.', { code: 'invalid_response', status: response.status });
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookup({ lat, lon, accuracy = null, speed = null, heading = null }, opts = {}) {
  const query = new URLSearchParams();
  query.set('lat', String(lat));
  query.set('lon', String(lon));
  if (Number.isFinite(accuracy)) query.set('accuracy', String(accuracy));
  if (Number.isFinite(speed)) query.set('speed', String(speed));
  if (Number.isFinite(heading)) query.set('heading', String(heading));
  return requestJson(`/api/lookup?${query.toString()}`, opts);
}

export async function fetchPlace(id, opts = {}) {
  const query = new URLSearchParams({ id: String(id) });
  return requestJson(`/api/place?${query.toString()}`, opts);
}

export async function fetchHealth(opts = {}) {
  try {
    return await requestJson('/api/health', { timeoutMs: 4000, ...opts });
  } catch {
    return null;
  }
}
