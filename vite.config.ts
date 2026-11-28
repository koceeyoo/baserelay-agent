import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages project site: served from /<repo-name>/
export default defineConfig({
  base: '/baserelay-agent/',
  plugins: [react(), tailwindcss()],
});
