import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset URLs make the production dist folder portable to any subdirectory or static host.
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  preview: {
    host: '0.0.0.0',
    port: 4174,
  },
});
