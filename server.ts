import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerAiRoutes } from './server/ai.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const HOST = '0.0.0.0';

const BLOCKED_DEV_EXACT_PATHS = new Set([
  '/server',
  '/server.ts',
  '/server.js',
  '/firebase-applet-config.json',
  '/firebase-blueprint.json',
  '/firestore.rules',
  '/draft_firestore.rules',
  '/security_spec.md',
  '/walkthrough.md',
  '/readme.md',
  '/package.json',
  '/package-lock.json',
  '/bun.lock',
  '/bun.lockb',
  '/tsconfig.json',
  '/vite.config.ts',
  '/eslint.config.mjs',
  '/metadata.json',
]);

function isBlockedDevPath(rawPath: string): { badEncoding?: boolean; blocked: boolean } {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return { badEncoding: true, blocked: true };
  }
  const normalized = (
    path.posix.normalize(decoded.replace(/\\/g, '/')).replace(/\/+$/, '') || '/'
  ).toLowerCase();
  if (normalized === '/@fs' || normalized.startsWith('/@fs/')) {
    return { blocked: true };
  }
  if (normalized === '/server' || normalized.startsWith('/server/')) {
    return { blocked: true };
  }
  if (BLOCKED_DEV_EXACT_PATHS.has(normalized)) {
    return { blocked: true };
  }
  // Block hidden dotfiles/directories (e.g. /.env, /.git, /.aistudio) while allowing Vite's pre-bundled /node_modules/.vite/
  const segments = normalized.split('/').filter(Boolean);
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.startsWith('.')) {
      const isViteDepCache = seg === '.vite' && i === 1 && segments[0] === 'node_modules';
      if (!isViteDepCache) {
        return { blocked: true };
      }
    }
  }
  return { blocked: false };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Safe headers that remain compatible with AI Studio iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  registerAiRoutes(app);

  // Return clean JSON errors for malformed JSON bodies or oversized payloads under /api
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!err) {
      next();
      return;
    }
    const record = err as { status?: number; statusCode?: number; type?: string };
    const status =
      record.type === 'entity.too.large'
        ? 413
        : record.status ?? record.statusCode ?? 400;
    const message =
      status === 413
        ? 'Dữ liệu gửi lên vượt quá giới hạn cho phép.'
        : 'Định dạng yêu cầu không hợp lệ.';
    res.status(status >= 400 && status < 600 ? status : 400).json({ error: message });
  });

  // Return JSON 404 for unknown API paths instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.resolve(distDir, 'index.html');

  if (!isProduction || !fs.existsSync(distIndex)) {
    // Prevent direct HTTP download of backend source, rules, security specs, and root config files in dev/preview mode
    app.use((req, res, next) => {
      const check = isBlockedDevPath(req.path);
      if (check.badEncoding) {
        res.status(400).type('text/plain').send('Bad Request');
        return;
      }
      if (check.blocked) {
        res.status(403).type('text/plain').send('Forbidden');
        return;
      }
      next();
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir, { dotfiles: 'ignore' }));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Tet Creative Studio listening on http://${HOST}:${PORT}`);
  });
}

void startServer();
