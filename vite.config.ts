import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    ...(process.env.VITE_PROXY_TARGET
      ? {
          proxy: {
            '/api': {
              target: process.env.VITE_PROXY_TARGET,
              changeOrigin: true,
            },
          },
        }
      : {}),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei'],
          'map-vendor': ['leaflet'],
          'motion-vendor': ['gsap', 'motion'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});
