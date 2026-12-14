import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks: {
          echarts: ['echarts', 'echarts-for-react'],
          geospatial: [
            'deck.gl',
            '@deck.gl/core',
            '@deck.gl/react',
            '@deck.gl/layers',
            '@deck.gl/aggregation-layers',
            'maplibre-gl',
            'react-map-gl/maplibre',
          ],
        },
      },
    },
  },
});
