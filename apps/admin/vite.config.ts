import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Strict CSP for the built app. Not in dev: Vite's hot reload needs inline scripts.
// frame-ancestors and HSTS can't be set in a meta tag: the host must send them as headers.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
    ),
};

export default defineConfig({
  plugins: [react(), csp],
  // One React: react-query sits at the repo root, next to another React copy from the mobile workspace.
  resolve: { dedupe: ['react', 'react-dom'] },
  // Same origin in dev: the admin cookie is first-party and SameSite=Strict.
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } },
  test: { globals: true },
});
