/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set both to use Supabase; leave them out to run on the in-memory mock. */
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
