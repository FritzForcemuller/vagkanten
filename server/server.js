import fsp from 'node:fs/promises';
import path from 'node:path';
import { gzip as gzipCallback } from 'node:zlib';
import { promisify } from 'node:util';
import { ValidationError, SourceError } from './errors.js';

const gzip = promisify(gzipCallback);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.mjs', '.json', '.webmanifest', '.svg', '.txt']);

function baseHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; font-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'self'; worker-src 'self'"
  };
}

function acceptsGzip(req) {
  return /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
}

async function send(req, res, status, extraHeaders, body, { compressible = false } = {}) {
  let payload = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  const headers = { ...baseHeaders(), ...extraHeaders };

  if (compressible && acceptsGzip(req) && payload.length >= 1024) {
    payload = await gzip(payload);
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  }
  headers['Content-Length'] = String(payload.length);

  res.writeHead(status, headers);
  if (req.method === 'HEAD') res.end();
  else res.end(payload);
}

function sendJson(req, res, status, data, extraHeaders = {}) {
  return send(req, res, status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders }, JSON.stringify(data), {
    compressible: true
  });
}

function sendError(req, res, status, code, message, extraHeaders = {}) {
  return sendJson(req, res, status, { error: { code, message } }, extraHeaders);
}

function sendText(req, res, status, text) {
  return send(
    req,
    res,
    status,
    { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    text,
    { compressible: true }
  );
}

function parseNumberParam(searchParams, name, { required = false, min, max } = {}) {
  const raw = searchParams.get(name);
  if (raw === null || raw === '') {
    if (required) throw new ValidationError(`Parametern ${name} saknas.`, 'invalid_position');
    return null;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new ValidationError(`Parametern ${name} är ogiltig.`, 'invalid_position');
  }
  if (min !== undefined && value < min) {
    throw new ValidationError(`Parametern ${name} är utanför giltigt intervall.`, 'invalid_position');
  }
  if (max !== undefined && value > max) {
    throw new ValidationError(`Parametern ${name} är utanför giltigt intervall.`, 'invalid_position');
  }
  return value;
}

function normalizeHeading(degrees) {
  if (!Number.isFinite(degrees)) return null;
  return ((degrees % 360) + 360) % 360;
}

async function serveStatic(req, res, pathname, publicRoot) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return sendText(req, res, 400, 'Ogiltig sökväg.');
  }
  if (decoded.includes('\0')) return sendText(req, res, 404, 'Sidan hittades inte.');

  const relative = decoded === '/' ? '/index.html' : decoded;
  const segments = relative.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === '.' || s === '..' || s.startsWith('.') || s.includes('\\'))) {
    return sendText(req, res, 404, 'Sidan hittades inte.');
  }

  const filePath = path.resolve(publicRoot, ...segments);
  if (!filePath.startsWith(publicRoot + path.sep)) {
    return sendText(req, res, 404, 'Sidan hittades inte.');
  }

  let stat;
  try {
    stat = await fsp.stat(filePath);
  } catch {
    return sendText(req, res, 404, 'Sidan hittades inte.');
  }
  if (!stat.isFile()) return sendText(req, res, 404, 'Sidan hittades inte.');

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  let body;
  try {
    body = await fsp.readFile(filePath);
  } catch {
    return sendText(req, res, 404, 'Sidan hittades inte.');
  }

  return send(
    req,
    res,
    200,
    {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
      'Content-Language': 'sv'
    },
    body,
    { compressible: COMPRESSIBLE.has(ext) }
  );
}

/**
 * Skapar en request-hanterare för appen. Alla beroenden injiceras för testbarhet.
 */
export function createApp({ lookupService, publicDir, version = '0.1.0', demo = false, logger = console }) {
  const publicRoot = path.resolve(publicDir);

  return async function handle(req, res) {
    const method = req.method || 'GET';
    const started = Date.now();
    let pathname = '/';

    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
      pathname = url.pathname;
    } catch {
      return sendError(req, res, 400, 'invalid_request', 'Ogiltig förfrågan.');
    }

    res.on('finish', () => {
      // Logga aldrig query-strängen: den kan innehålla position.
      logger?.info?.(`${method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
    });

    try {
      if (method !== 'GET' && method !== 'HEAD') {
        return sendError(req, res, 405, 'method_not_allowed', 'Metoden stöds inte.', { Allow: 'GET, HEAD' });
      }

      if (pathname === '/api/health') {
        return sendJson(req, res, 200, { status: 'ok', version, demo: !!demo, time: new Date().toISOString() });
      }

      if (pathname === '/api/lookup') {
        const lat = parseNumberParam(url.searchParams, 'lat', { required: true, min: -90, max: 90 });
        const lon = parseNumberParam(url.searchParams, 'lon', { required: true, min: -180, max: 180 });
        const accuracy = parseNumberParam(url.searchParams, 'accuracy', { min: 0, max: 100000 });
        const speed = parseNumberParam(url.searchParams, 'speed', { min: 0, max: 500 });
        const headingRaw = parseNumberParam(url.searchParams, 'heading', { min: -720, max: 720 });
        const heading = normalizeHeading(headingRaw);

        const result = await lookupService.lookup({
          lat,
          lon,
          accuracyM: accuracy,
          speedKmh: speed,
          heading
        });
        return sendJson(req, res, 200, result);
      }

      if (pathname === '/api/place') {
        const idRaw = url.searchParams.get('id');
        if (!idRaw || !/^\d{1,10}$/.test(idRaw)) {
          return sendError(req, res, 400, 'invalid_id', 'Platsen saknas eller är ogiltig.');
        }
        const result = await lookupService.getPlace(Number(idRaw));
        if (!result) return sendError(req, res, 404, 'not_found', 'Platsen hittades inte.');
        return sendJson(req, res, 200, result);
      }

      if (pathname.startsWith('/api/')) {
        return sendError(req, res, 404, 'not_found', 'Sidan hittades inte.');
      }

      return await serveStatic(req, res, pathname, publicRoot);
    } catch (err) {
      if (err instanceof ValidationError) {
        return sendError(req, res, 400, err.code || 'invalid_request', err.message);
      }
      if (err instanceof SourceError) {
        return sendError(req, res, 502, 'source_error', 'Kunde inte hämta platsen just nu. Försök igen.');
      }
      logger?.error?.(`Fel vid ${method} ${pathname}: ${err?.message || err}`);
      return sendError(req, res, 500, 'internal_error', 'Något gick fel. Försök igen.');
    }
  };
}
