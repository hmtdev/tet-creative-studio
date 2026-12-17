import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv, type Plugin} from 'vite';

const VIRTUAL_FIREBASE_CONFIG_ID = 'virtual:firebase-config';
const RESOLVED_FIREBASE_CONFIG_ID = `\0${VIRTUAL_FIREBASE_CONFIG_ID}`;

function createFirebaseConfigPlugin(mode: string): Plugin {
  return {
    name: 'firebase-config-loader',
    resolveId(id) {
      if (id === VIRTUAL_FIREBASE_CONFIG_ID) {
        return RESOLVED_FIREBASE_CONFIG_ID;
      }
    },
    load(id) {
      if (id !== RESOLVED_FIREBASE_CONFIG_ID) {
        return;
      }
      const env = loadEnv(mode, process.cwd(), 'VITE_');
      const configPath = path.resolve(import.meta.dirname, 'firebase-applet-config.json');
      let fileCfg: Record<string, unknown> = {};
      if (fs.existsSync(configPath)) {
        try {
          fileCfg = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Record<string, unknown>;
        } catch {
          fileCfg = {};
        }
      }
      const pick = (envKey: string, fileKey: string): string => {
        const fromEnv = (process.env[envKey] ?? env[envKey] ?? '').trim();
        if (fromEnv) return fromEnv;
        const fromFile = fileCfg[fileKey];
        return typeof fromFile === 'string' ? fromFile.trim() : '';
      };

      // Expose only the public Firebase Web SDK fields required by initializeApp & getFirestore.
      const publicConfig = {
        projectId: pick('VITE_FIREBASE_PROJECT_ID', 'projectId'),
        appId: pick('VITE_FIREBASE_APP_ID', 'appId'),
        apiKey: pick('VITE_FIREBASE_API_KEY', 'apiKey'),
        authDomain: pick('VITE_FIREBASE_AUTH_DOMAIN', 'authDomain'),
        firestoreDatabaseId: pick('VITE_FIREBASE_DATABASE_ID', 'firestoreDatabaseId'),
        storageBucket: pick('VITE_FIREBASE_STORAGE_BUCKET', 'storageBucket'),
        messagingSenderId: pick('VITE_FIREBASE_MESSAGING_SENDER_ID', 'messagingSenderId'),
        measurementId: pick('VITE_FIREBASE_MEASUREMENT_ID', 'measurementId'),
      };
      return `export default ${JSON.stringify(publicConfig)};`;
    },
  };
}

export default defineConfig(({mode}) => {
  return {
    plugins: [
      createFirebaseConfigPlugin(mode),
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'fabric', 'qrcode', 'jsqr', 'idb'],
      exclude: ['@imgly/background-removal', 'onnxruntime-web'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.rules',
          'firebase-applet-config.json',
          'firebase-blueprint.json',
          'security_spec.md',
          'walkthrough.md',
          'server/**',
          'server.ts',
        ],
      },
    },
  };
});
