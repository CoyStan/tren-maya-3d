import { defineConfig } from 'vite'

// En GitHub Pages: VITE_BASE=/tren-maya-3d/ npm run build
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'maplibre', test: /maplibre-gl/ }, { name: 'three', test: /node_modules.three/ }] } } } },
})
