import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        react(),
        wasm(),               // required for @react-three/rapier WASM physics engine
        topLevelAwait(),      // required for Rapier's async WASM initialization
    ],

    server: {
        port: 3000,
        open: false,
        proxy: {
            // Proxy /api calls to the FastAPI backend — eliminates CORS in development
            '/api': {
                target: 'http://127.0.0.1:8000',
                changeOrigin: true,
            },
        },
    },

    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },

    build: {
        target: 'esnext',     // needed for top-level await in production build
        outDir: 'build',      // keep same output dir as CRA for compatibility
        chunkSizeWarningLimit: 2200,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes('node_modules')) return undefined;

                    if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router-dom/')) {
                        return 'vendor';
                    }

                    if (id.includes('/three/') || id.includes('/three-stdlib/')) {
                        return 'three';
                    }

                    if (id.includes('/@react-three/fiber/') || id.includes('/@react-three/drei/') || id.includes('/@react-three/postprocessing/')) {
                        return 'react-three';
                    }

                    if (id.includes('/@react-three/rapier/')) {
                        return 'rapier';
                    }

                    if (id.includes('/recharts/') || id.includes('/framer-motion/')) {
                        return 'charts';
                    }

                    return undefined;
                },
            },
        },
    },

    test: {
        globals: true,        // exposes jest.fn(), jest.mock(), expect() globally — no imports needed
        environment: 'jsdom', // browser-like DOM environment for @testing-library/react
        setupFiles: './src/setupTests.ts',
        coverage: {
            provider: 'v8',
            include: ['src/**/*.{ts,tsx}'],
            exclude: [
                'src/index.tsx',
                'src/reportWebVitals.ts',
                'src/**/*.test.{ts,tsx}',
                'src/**/*.test.{js,jsx}',
            ],
            thresholds: {
                statements: 60,
                branches: 50,
                functions: 55,
                lines: 60,
            },
        },
    },
});
