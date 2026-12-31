import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { MobileCompanionStatus } from '../../../shared/types.js';
import { generateQrSvg } from './qrSvg.js';

function getLanIpv4(): string | null {
  const ifaces = os.networkInterfaces();
  const preferred: string[] = [];
  const fallback: string[] = [];
  for (const [name, list] of Object.entries(ifaces)) {
    if (!list) continue;
    for (const addr of list) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      const ip = addr.address;
      if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) {
        if (/wi-?fi|wlan|ethernet/i.test(name)) preferred.push(ip);
        else fallback.push(ip);
      }
    }
  }
  return preferred[0] || fallback[0] || null;
}

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const ALLOWED_PROXY_PREFIXES = [
  '/api/state',
  '/api/champions',
  '/api/draft/variant',
  '/api/draft/enemy',
  '/api/draft/role',
  '/api/loadout/apply',
  '/api/runes/import',
  '/api/config',
  '/api/tier-list',
  '/api/pro-builds/status',
  '/api/pro-builds/sync',
  '/api/live/spell-timer',
  '/api/modes/',
];

export class MobileCompanionBridge {
  private server: http.Server | null = null;
  private port = 4748;
  private pin: string | null = null;
  private ip: string | null = null;
  private qrSvg: string | null = null;
  private connectedClients = 0;

  constructor(
    private readonly getLocalServerPort: () => number,
    private readonly getClientDistPath: () => string | null
  ) {}

  public getStatus(): MobileCompanionStatus {
    const enabled = Boolean(this.server && this.pin);
    const ip = enabled ? this.ip : null;
    const url = enabled && ip && this.pin ? `http://${ip}:${this.port}/?view=mobile&token=${this.pin}` : null;
    return {
      enabled,
      port: this.port,
      ip,
      pin: enabled ? this.pin : null,
      url,
      qrSvg: enabled ? this.qrSvg : null,
      connectedClients: this.connectedClients,
    };
  }

  public async enable(preferredPort = 4748): Promise<MobileCompanionStatus> {
    if (this.server) return this.getStatus();

    const pin = String(crypto.randomInt(100000, 999999));
    const ip = getLanIpv4() || '127.0.0.1';

    const server = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(preferredPort, '0.0.0.0', () => {
        server.removeListener('error', reject);
        resolve();
      });
    });

    const address = server.address();
    const boundPort = typeof address === 'object' && address ? address.port : preferredPort;
    this.server = server;
    this.port = boundPort;
    this.pin = pin;
    this.ip = ip;

    const targetUrl = `http://${ip}:${boundPort}/?view=mobile&token=${pin}`;
    try {
      this.qrSvg = generateQrSvg(targetUrl, 210);
    } catch {
      this.qrSvg = null;
    }

    return this.getStatus();
  }

  public async disable(): Promise<MobileCompanionStatus> {
    if (!this.server) return this.getStatus();
    const s = this.server;
    this.server = null;
    this.pin = null;
    this.qrSvg = null;
    this.connectedClients = 0;
    await new Promise<void>((resolve) => s.close(() => resolve()));
    return this.getStatus();
  }

  private isAuthorized(req: http.IncomingMessage, parsedUrl: URL): boolean {
    if (!this.pin) return false;
    const headerToken = req.headers['x-prio-mobile-token'];
    if (typeof headerToken === 'string' && headerToken.trim() === this.pin) return true;
    const qToken = parsedUrl.searchParams.get('token');
    if (qToken && qToken.trim() === this.pin) return true;
    return false;
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
    const pathname = parsedUrl.pathname;

    // 1. Proxy seguro a la API local (SIEMPRE requiere PIN)
    if (pathname.startsWith('/api/')) {
      if (!this.isAuthorized(req, parsedUrl)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, message: 'PIN móvil inválido o ausente.' }));
        return;
      }

      const allowed = ALLOWED_PROXY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
      if (!allowed) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, message: 'Endpoint no expuesto al móvil.' }));
        return;
      }

      this.connectedClients = Math.max(1, this.connectedClients);
      const localPort = this.getLocalServerPort();
      const targetUrl = `http://127.0.0.1:${localPort}${pathname}${parsedUrl.search}`;

      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      let bodyBuf = Buffer.concat(chunks);

      // Limitar modificaciones desde móvil en /api/config
      if (pathname === '/api/config' && req.method === 'POST' && bodyBuf.length > 0) {
        try {
          const parsed = JSON.parse(bodyBuf.toString('utf8')) as Record<string, unknown>;
          const safe: Record<string, unknown> = {};
          if (typeof parsed.zenMode === 'boolean') safe.zenMode = parsed.zenMode;
          if (parsed.flashKey === 'D' || parsed.flashKey === 'F') safe.flashKey = parsed.flashKey;
          if (parsed.overlay && typeof parsed.overlay === 'object') {
            safe.overlay = parsed.overlay;
          }
          bodyBuf = Buffer.from(JSON.stringify(safe), 'utf8');
        } catch {
          bodyBuf = Buffer.from('{}', 'utf8');
        }
      }

      const proxyReq = http.request(
        targetUrl,
        {
          method: req.method || 'GET',
          headers: {
            host: `127.0.0.1:${localPort}`,
            'content-type': 'application/json',
            ...(bodyBuf.length > 0 ? { 'content-length': Buffer.byteLength(bodyBuf) } : {}),
          },
        },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 200, {
            'Content-Type': proxyRes.headers['content-type'] || 'application/json',
            'Cache-Control': 'no-store',
          });
          proxyRes.pipe(res);
        }
      );
      proxyReq.on('error', () => {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, message: 'No se pudo conectar al servidor local.' }));
      });
      if (bodyBuf.length > 0) proxyReq.write(bodyBuf);
      proxyReq.end();
      return;
    }

    // 2. Archivos estáticos de la app cliente compilada (PWA Android)
    const distDir = this.getClientDistPath();
    if (!distDir || !fs.existsSync(distDir)) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Prio UI no compilada. Ejecuta npm run build.');
      return;
    }

    const rel = pathname === '/' ? '/index.html' : pathname;
    const safePath = path.normalize(path.join(distDir, rel));
    if (!safePath.startsWith(path.normalize(distDir))) {
      res.writeHead(403);
      res.end();
      return;
    }
    const targetFile = fs.existsSync(safePath) && fs.statSync(safePath).isFile()
      ? safePath
      : path.join(distDir, 'index.html');
    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
    });
    fs.createReadStream(targetFile).pipe(res);
  }
}
