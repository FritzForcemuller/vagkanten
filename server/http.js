import { setTimeout as delay } from 'node:timers/promises';

export class HttpError extends Error {
  constructor(message, { code = 'http_error', status = 0, retryAfterMs = 0, retryable = false, cause } = {}) {
    super(message, { cause });
    this.name = 'HttpError';
    this.code = code;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.retryable = retryable;
  }
}

/**
 * Artighet: sätter ett minsta tidsgap mellan anrop till samma värd. Anropen körs i tur och ordning.
 * (Wikimedia och OSM Nominatim har regler om rimlig belastning.)
 */
export function createHostQueue({ minGapMs = 0, now = () => Date.now(), sleep = (ms) => delay(ms) } = {}) {
  let tail = Promise.resolve();
  let lastStart = -Infinity;

  return function schedule(fn, signal) {
    const run = tail.then(async () => {
      if (signal?.aborted) throw signal.reason ?? new Error('aborted');
      const wait = minGapMs - (now() - lastStart);
      if (wait > 0) await sleep(wait);
      if (signal?.aborted) throw signal.reason ?? new Error('aborted');
      lastStart = now();
      return fn();
    });
    tail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  };
}

function parseRetryAfter(value) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  const date = Date.parse(value);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return 0;
}

/**
 * Liten JSON-klient med timeout, artig kö och försök igen vid 429/5xx/nätverksfel.
 * Alla anrop är GET; ingen data skickas i klartext utöver URL:en.
 */
export function createHttpClient({
  userAgent = 'Vagkanten/0.1',
  minGapMs = 0,
  defaultTimeoutMs = 4500,
  defaultRetries = 2,
  retryBaseMs = 350,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  sleep = (ms) => delay(ms)
} = {}) {
  const schedule = createHostQueue({ minGapMs, now, sleep });

  async function getJson(url, { headers = {}, timeoutMs = defaultTimeoutMs, retries = defaultRetries, signal } = {}) {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal?.aborted) throw new HttpError('Anropet avbröts.', { code: 'aborted' });
      const timeoutSignal = AbortSignal.timeout(Math.max(1, timeoutMs));
      const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

      let response;
      try {
        response = await schedule(
          () =>
            fetchImpl(url, {
              method: 'GET',
              headers: { 'User-Agent': userAgent, Accept: 'application/json', ...headers },
              redirect: 'follow',
              signal: combined
            }),
          signal
        );
      } catch (err) {
        const name = err?.name || '';
        const code = name === 'TimeoutError' ? 'timeout' : signal?.aborted ? 'aborted' : 'network';
        lastError = new HttpError('Nätverksfel', { code, retryable: true, cause: err });
        if (code === 'aborted') throw lastError;
        if (attempt < retries) {
          await sleep(Math.min(2500, retryBaseMs * 2 ** attempt));
          if (signal?.aborted) throw new HttpError('Anropet avbröts.', { code: 'aborted' });
          continue;
        }
        throw lastError;
      }

      if (!response.ok) {
        const status = response.status;
        const retryAfterMs = parseRetryAfter(response.headers?.get?.('retry-after'));
        const retryable = status === 429 || status === 408 || status >= 500;
        lastError = new HttpError(`HTTP ${status}`, {
          code: status === 429 ? 'rate_limited' : 'http_error',
          status,
          retryAfterMs,
          retryable
        });
        if (!retryable || attempt === retries) throw lastError;
        const wait = retryAfterMs > 0 ? Math.min(3000, retryAfterMs) : Math.min(2500, retryBaseMs * 2 ** attempt);
        await sleep(wait);
        continue;
      }

      try {
        return await response.json();
      } catch (err) {
        throw new HttpError('Ogiltigt JSON-svar', { code: 'invalid_json', cause: err });
      }
    }
    throw lastError ?? new HttpError('Okänt fel');
  }

  return { getJson };
}
