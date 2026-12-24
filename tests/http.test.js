import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttpClient, createHostQueue, HttpError } from '../server/http.js';

function response(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
        return key ? headers[key] : null;
      }
    },
    async json() {
      return body;
    }
  };
}

test('createHostQueue håller minsta tidsgap mellan anrop', async () => {
  const starts = [];
  const queue = createHostQueue({ minGapMs: 25 });
  const task = () => {
    starts.push(Date.now());
    return Promise.resolve('ok');
  };
  const results = await Promise.all([queue(task), queue(task), queue(task)]);
  assert.deepEqual(results, ['ok', 'ok', 'ok']);
  assert.equal(starts.length, 3);
  assert.ok(starts[1] - starts[0] >= 20, `gap 1 var ${starts[1] - starts[0]} ms`);
  assert.ok(starts[2] - starts[1] >= 20, `gap 2 var ${starts[2] - starts[1]} ms`);
});

test('getJson skickar User-Agent och returnerar JSON', async () => {
  let seen;
  const client = createHttpClient({
    userAgent: 'VagkantenTest/1.0',
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return response(200, { ok: true });
    }
  });
  const data = await client.getJson('https://example.test/x', { headers: { 'Accept-Language': 'sv' } });
  assert.deepEqual(data, { ok: true });
  assert.equal(seen.url, 'https://example.test/x');
  assert.equal(seen.init.method, 'GET');
  assert.equal(seen.init.headers['User-Agent'], 'VagkantenTest/1.0');
  assert.equal(seen.init.headers['Accept-Language'], 'sv');
  assert.equal(seen.init.redirect, 'follow');
  assert.ok(seen.init.signal instanceof AbortSignal);
});

test('getJson försöker igen vid 429 med Retry-After', async () => {
  let calls = 0;
  const sleeps = [];
  const client = createHttpClient({
    fetchImpl: async () => {
      calls++;
      return calls === 1 ? response(429, null, { 'Retry-After': '1' }) : response(200, { ok: true });
    },
    sleep: async (ms) => {
      sleeps.push(ms);
    }
  });
  const data = await client.getJson('https://example.test/x');
  assert.deepEqual(data, { ok: true });
  assert.equal(calls, 2);
  assert.deepEqual(sleeps, [1000]);
});

test('getJson försöker igen vid 5xx och kastar efter maxförsök', async () => {
  let calls = 0;
  const sleeps = [];
  const client = createHttpClient({
    fetchImpl: async () => {
      calls++;
      return response(503, null);
    },
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    retryBaseMs: 10
  });
  await assert.rejects(
    () => client.getJson('https://example.test/x', { retries: 2 }),
    (err) => err instanceof HttpError && err.code === 'http_error' && err.status === 503
  );
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [10, 20]);
});

test('getJson försöker inte igen vid 404', async () => {
  let calls = 0;
  const client = createHttpClient({
    fetchImpl: async () => {
      calls++;
      return response(404, null);
    },
    sleep: async () => {}
  });
  await assert.rejects(
    () => client.getJson('https://example.test/x'),
    (err) => err instanceof HttpError && err.status === 404 && err.code === 'http_error'
  );
  assert.equal(calls, 1);
});

test('getJson hanterar nätverksfel med försök igen', async () => {
  let calls = 0;
  const client = createHttpClient({
    fetchImpl: async () => {
      calls++;
      if (calls === 1) throw new TypeError('fetch failed');
      return response(200, { recovered: true });
    },
    sleep: async () => {}
  });
  const data = await client.getJson('https://example.test/x');
  assert.deepEqual(data, { recovered: true });
  assert.equal(calls, 2);
});

test('getJson kastar HttpError med code network efter att alla försök misslyckats', async () => {
  const client = createHttpClient({
    fetchImpl: async () => {
      throw new TypeError('fetch failed');
    },
    sleep: async () => {}
  });
  await assert.rejects(
    () => client.getJson('https://example.test/x', { retries: 1 }),
    (err) => err instanceof HttpError && err.code === 'network'
  );
});

test('getJson respekterar timeout och kastar timeout-fel', async () => {
  const client = createHttpClient({
    fetchImpl: (url, init) =>
      new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason || new Error('aborted')));
      }),
    sleep: async () => {}
  });
  await assert.rejects(
    () => client.getJson('https://example.test/x', { timeoutMs: 15, retries: 0 }),
    (err) => err instanceof HttpError && err.code === 'timeout'
  );
});

test('getJson kastar invalid_json när svaret inte är JSON', async () => {
  const client = createHttpClient({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      async json() {
        throw new SyntaxError('bad json');
      }
    })
  });
  await assert.rejects(
    () => client.getJson('https://example.test/x'),
    (err) => err instanceof HttpError && err.code === 'invalid_json'
  );
});

test('getJson avbryter direkt när yttre signal redan är aborterad', async () => {
  const controller = new AbortController();
  controller.abort();
  let called = false;
  const client = createHttpClient({
    fetchImpl: async () => {
      called = true;
      return response(200, {});
    }
  });
  await assert.rejects(
    () => client.getJson('https://example.test/x', { signal: controller.signal }),
    (err) => err instanceof HttpError && err.code === 'aborted'
  );
  assert.equal(called, false);
});
