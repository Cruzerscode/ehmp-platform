import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {buildHospitalBundleZip, validateBundleRequestBody} from './serverBundle';

export default defineConfig(() => {
  return {
    plugins: [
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'silent-lan-api-dev-fallback',
        apply: 'serve',
        configureServer(server) {
          if (process.env.VITE_LAN_API_TARGET) return;
          server.middlewares.use((req, res, next) => {
            const url = req.url || '';
            if (url === '/api/node-config' || url.startsWith('/api/node-config?')) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ defaultTenantCode: null }));
              return;
            }
            if (url === '/api/lan-info' || url.startsWith('/api/lan-info?')) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  mode: 'none',
                  port: 3000,
                  hostIps: [],
                  urls: [],
                  version: 0,
                  updatedAt: null,
                })
              );
              return;
            }
            if (url === '/api/state' || url.startsWith('/api/state?')) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  exists: false,
                  version: 0,
                  updatedAt: null,
                  sourceClientId: null,
                  controlPlane: null,
                  hospitalOps: null,
                })
              );
              return;
            }
            if (
              req.method === 'POST' &&
              (url === '/api/export-hospital-bundle' || url.startsWith('/api/export-hospital-bundle?'))
            ) {
              const MAX_BYTES = 15 * 1024 * 1024;
              const chunks: Buffer[] = [];
              let totalBytes = 0;
              let aborted = false;

              req.on('data', (chunk: Buffer) => {
                totalBytes += chunk.length;
                if (totalBytes > MAX_BYTES) {
                  aborted = true;
                  res.statusCode = 413;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ ok: false, error: 'Payload exceeds 15MB limit.' }));
                  req.destroy();
                  return;
                }
                chunks.push(chunk);
              });

              req.on('end', () => {
                if (aborted) return;
                try {
                  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
                  const validated = validateBundleRequestBody(parsed);
                  if (!validated.ok) {
                    res.statusCode = 400;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ ok: false, error: validated.error }));
                    return;
                  }
                  const { filename, buffer, includedDist } = buildHospitalBundleZip(
                    process.cwd(),
                    validated.payload
                  );
                  res.statusCode = 200;
                  res.setHeader('Content-Type', 'application/zip');
                  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                  res.setHeader('Cache-Control', 'no-store');
                  res.setHeader('X-Content-Type-Options', 'nosniff');
                  res.setHeader('X-Bundle-Includes-Dist', includedDist ? 'true' : 'false');
                  res.end(buffer);
                } catch {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ ok: false, error: 'Failed to build hospital platform package.' }));
                }
              });
              return;
            }
            next();
          });
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      ...(process.env.VITE_LAN_API_TARGET
        ? {
            proxy: {
              '/api': {
                target: process.env.VITE_LAN_API_TARGET,
                changeOrigin: true,
              },
            },
          }
        : {}),
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
