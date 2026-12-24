import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Politique de sécurité du contenu (CSP) écrite dans index.html au moment du build.
 *
 * Filet de sécurité : l'hébergeur devrait aussi l'envoyer en en-tête HTTP (render.yaml), mais tant que
 * ces en-têtes ne sont pas appliqués, la balise <meta> protège déjà le site contre l'exécution de scripts
 * injectés. L'origine de l'API est ajoutée quand VITE_API_BASE_URL est une adresse absolue
 * (sinon l'API est servie par le même domaine, couvert par 'self').
 * frame-ancestors et upgrade-insecure-requests ne sont valables qu'en en-tête : ils restent dans render.yaml.
 */
function contentSecurityPolicy(apiBase: string): Plugin {
  const apiOrigin = /^https?:\/\//.test(apiBase) ? new URL(apiBase).origin : '';
  const policy = [
    "default-src 'self'",
    "script-src 'self' https://*.googletagmanager.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:" + (/^http:\/\//.test(apiOrigin) ? ` ${apiOrigin}` : ''),
    [
      "connect-src 'self'",
      apiOrigin,
      'https://res.cloudinary.com https://fonts.googleapis.com https://fonts.gstatic.com',
      'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com'
    ].filter(Boolean).join(' '),
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join('; ');
  return {
    name: 'speedshift-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }]
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  return {
    plugins: [react(), contentSecurityPolicy(env.VITE_API_BASE_URL || '/api')],
    server: {
      port: 5173,
      host: '0.0.0.0',
      proxy: {
        '/api': 'http://localhost:8080',
        '/uploads': 'http://localhost:8080',
        '/ws': {
          target: 'ws://localhost:8080',
          ws: true
        }
      }
    },
    preview: {
      port: 4173,
      host: '0.0.0.0'
    }
  };
});
