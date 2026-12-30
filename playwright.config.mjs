import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests',
    testMatch: '**/*.spec.mjs',
    use: { baseURL: 'http://127.0.0.1:4173' },
    webServer: {
        command: 'pnpm exec vite --host 127.0.0.1 --port 4173 --strictPort',
        url: 'http://127.0.0.1:4173/tests/e2e/annotator.html',
    },
});
