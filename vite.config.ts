import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // No GitHub Pages o app fica em /app-treino/; no Cloudflare Pages, na raiz.
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icone-192.png', 'icone-512.png'],
      manifest: {
        name: 'Treino das Amigas',
        short_name: 'Treino',
        description: 'Treino personalizado com IA, para fazer junto com as amigas.',
        lang: 'pt-BR',
        theme_color: '#1A1B4B',
        background_color: '#F4F5FF',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
