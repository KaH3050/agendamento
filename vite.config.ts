import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import firebase from './firebase.json' with { type: 'json' }

// The browser tests run on "vite preview": with the live site's headers, a page
// that breaks the content security policy fails there and not after the deploy.
const liveHeaders = firebase.hosting.headers.find(({ source }) => source === '**')

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  preview: {
    headers: Object.fromEntries(
      liveHeaders?.headers.map(({ key, value }) => [key, value]) ?? [],
    ),
  },
  build: {
    rolldownOptions: {
      output: {
        // Libraries change far less often than the app. In files of their own,
        // a returning visitor keeps them cached when a new version goes out.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
            },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'supabase/tests/*.test.ts'],
  },
})
