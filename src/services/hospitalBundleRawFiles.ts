// Raw project source files and binary asset URLs collected by Vite at build time
// so browser-only hospital ZIP exports include the complete runnable platform.

export const BUNDLED_RAW_FILES: Record<string, string> = import.meta.glob<string>(
  [
    '/index.html',
    '/package.json',
    '/tsconfig.json',
    '/vite.config.ts',
    '/server.ts',
    '/serverBundle.ts',
    '/vercel.json',
    '/.env.example',
    '/metadata.json',
    '/src/**/*.{ts,tsx,js,jsx,mjs,cjs,css,json,sql,md,txt,svg}',
    '!/src/services/hospitalBundleRawFiles.ts',
    '/supabase/**/*.sql',
    '/installer/**/*.{bat,ps1,cmd,txt}',
  ],
  { query: '?raw', import: 'default', eager: true }
);

export const BUNDLED_SRC_ASSET_URLS: Record<string, string> = import.meta.glob<string>(
  ['/src/assets/**/*'],
  { query: '?url', import: 'default', eager: true }
);

export const BUNDLED_PUBLIC_FILES: string[] = [
  'apple-touch-icon.png',
  'assets/aistudio/Geometric_MV_lettermark_logo_icon_6f70ead3_10c6b04a.jpg',
  'assets/aistudio/WhatsApp_Image_2026-12-29_at_2.57.48_AM_94491d7c.jpeg',
  'bello-timothy-avatar.jpg',
  'icon.svg',
  'manifest.json',
  'motiv8x-logo-dark.png',
  'motiv8x-logo-light.png',
  'multiv8x-logo-dark.png',
  'multiv8x-logo-light.png',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
  'sw.js',
];
