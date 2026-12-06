import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST_PASSCODE = process.env.HOST_PASSCODE || 'DB2027';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'rsvps.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

let writeQueue = Promise.resolve();

/**
 * Ensures the RSVP data file exists on disk.
 */
async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, '[]\n', 'utf8');
  }
}

/**
 * Reads all RSVP records from disk.
 * @returns {Promise<Array<object>>}
 */
async function readRsvps() {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

/**
 * Atomically writes all RSVP records using a serialized write queue.
 * @param {Array<object>} rsvps
 */
function writeRsvps(rsvps) {
  const next = writeQueue.then(async () => {
    await ensureDataFile();
    const tmpFile = `${DATA_FILE}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(rsvps, null, 2) + '\n', 'utf8');
    await fs.rename(tmpFile, DATA_FILE);
  });
  writeQueue = next.catch(() => {});
  return next;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 64 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw Object.assign(new Error('Request body too large'), { statusCode: 413 });
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 });
  }
}

function createHostToken() {
  const exp = Date.now() + 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ role: 'host', exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyHostToken(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return decoded.role === 'host' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function extractToken(req, urlObj) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return urlObj.searchParams.get('token') || '';
}

function sanitizeText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

/**
 * Validates and normalizes an incoming RSVP submission.
 * Note: There is intentionally no maximum seat limit.
 */
function normalizeRsvpInput(body) {
  const fullName = sanitizeText(body.fullName, 120);
  if (!fullName) {
    throw Object.assign(new Error('Please enter your full name.'), { statusCode: 400 });
  }

  const attendance = body.attendance === 'attending' || body.attendance === 'declining'
    ? body.attendance
    : null;
  if (!attendance) {
    throw Object.assign(new Error('Please select whether you will attend.'), { statusCode: 400 });
  }

  let partySize = 0;
  if (attendance === 'attending') {
    const rawSize = Number(body.partySize ?? 1);
    if (!Number.isInteger(rawSize) || rawSize < 1) {
      throw Object.assign(new Error('Party size must be at least 1 guest.'), { statusCode: 400 });
    }
    partySize = rawSize;
  }

  const companions = Array.isArray(body.companions)
    ? body.companions.map((c) => sanitizeText(c, 100)).filter(Boolean)
    : [];

  return {
    fullName,
    email: sanitizeText(body.email, 160),
    phone: sanitizeText(body.phone, 40),
    attendance,
    partySize,
    companions,
    dietaryNotes: sanitizeText(body.dietaryNotes, 300),
    message: sanitizeText(body.message, 800)
  };
}

function computeStats(rsvps) {
  let attendingResponses = 0;
  let decliningResponses = 0;
  let totalAttendingGuests = 0;
  let dietaryCount = 0;

  for (const r of rsvps) {
    if (r.attendance === 'attending') {
      attendingResponses += 1;
      totalAttendingGuests += Number(r.partySize) || 1;
      if (r.dietaryNotes) dietaryCount += 1;
    } else {
      decliningResponses += 1;
    }
  }

  return {
    totalResponses: rsvps.length,
    attendingResponses,
    decliningResponses,
    totalAttendingGuests,
    dietaryCount,
    seatLimit: null
  };
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(rsvps) {
  const headers = [
    'Full Name',
    'Status',
    'Party Size',
    'Companion Names',
    'Email',
    'Phone',
    'Dietary Notes',
    'Message',
    'Submitted At'
  ];
  const rows = rsvps.map((r) => [
    r.fullName,
    r.attendance === 'attending' ? 'Willing to Join (Attending)' : 'Unable to Attend (Declining)',
    r.partySize,
    (r.companions || []).join('; '),
    r.email,
    r.phone,
    r.dietaryNotes,
    r.message,
    r.submittedAt
  ]);
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
}

async function handleApi(req, res, urlObj) {
  const { pathname } = urlObj;

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, seatLimit: null });
  }

  if (req.method === 'POST' && pathname === '/api/rsvps') {
    const body = await readJsonBody(req);
    const normalized = normalizeRsvpInput(body);
    const now = new Date().toISOString();
    const record = {
      id: crypto.randomUUID(),
      ...normalized,
      submittedAt: now,
      updatedAt: now
    };
    const rsvps = await readRsvps();
    rsvps.unshift(record);
    await writeRsvps(rsvps);
    return sendJson(res, 201, { rsvp: record });
  }

  if (req.method === 'POST' && pathname === '/api/host/login') {
    const body = await readJsonBody(req);
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    const a = Buffer.from(passcode);
    const b = Buffer.from(HOST_PASSCODE);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return sendJson(res, 401, { error: 'Incorrect host passcode.' });
    }
    return sendJson(res, 200, { token: createHostToken() });
  }

  if (pathname.startsWith('/api/host/')) {
    const token = extractToken(req, urlObj);
    if (!verifyHostToken(token)) {
      return sendJson(res, 401, { error: 'Host authentication required.' });
    }

    if (req.method === 'GET' && pathname === '/api/host/rsvps') {
      const rsvps = await readRsvps();
      return sendJson(res, 200, { rsvps, stats: computeStats(rsvps) });
    }

    if (req.method === 'GET' && pathname === '/api/host/export.csv') {
      const rsvps = await readRsvps();
      const csv = buildCsv(rsvps);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="dominique-bryan-rsvps.csv"',
        'Content-Length': Buffer.byteLength(csv),
        'Cache-Control': 'no-store'
      });
      res.end(csv);
      return;
    }

    const itemMatch = pathname.match(/^\/api\/host\/rsvps\/([a-zA-Z0-9-]+)$/);
    if (itemMatch) {
      const id = itemMatch[1];
      const rsvps = await readRsvps();
      const idx = rsvps.findIndex((r) => r.id === id);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'RSVP record not found.' });
      }

      if (req.method === 'PATCH') {
        const body = await readJsonBody(req);
        const existing = rsvps[idx];
        const merged = normalizeRsvpInput({ ...existing, ...body });
        rsvps[idx] = {
          ...existing,
          ...merged,
          updatedAt: new Date().toISOString()
        };
        await writeRsvps(rsvps);
        return sendJson(res, 200, { rsvp: rsvps[idx], stats: computeStats(rsvps) });
      }

      if (req.method === 'DELETE') {
        rsvps.splice(idx, 1);
        await writeRsvps(rsvps);
        return sendJson(res, 200, { deletedId: id, stats: computeStats(rsvps) });
      }
    }
  }

  return sendJson(res, 404, { error: 'Not found' });
}

async function serveStatic(req, res, pathname) {
  let relPath = pathname === '/' ? '/index.html' : pathname;
  if (relPath === '/host' || relPath === '/host/') {
    relPath = '/host.html';
  }

  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error('Not a file');
    const ext = path.extname(filePath).toLowerCase();
    const content = await fs.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': content.length
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method Not Allowed');
      return;
    }
    await serveStatic(req, res, urlObj.pathname);
  } catch (err) {
    const status = err.statusCode || 500;
    sendJson(res, status, { error: err.message || 'Internal server error' });
  }
});

ensureDataFile().then(() => {
  server.listen(PORT, () => {
    console.log(`Dominique & Bryan Wedding RSVP running at http://localhost:${PORT}`);
    console.log(`Host Portal available at http://localhost:${PORT}/host (Passcode: ${HOST_PASSCODE})`);
  });
});
