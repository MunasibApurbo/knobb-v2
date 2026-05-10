/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  readonly VITE_HIFI_HOST?: string;
  readonly VITE_HIFI_USERNAME?: string;
  readonly VITE_HIFI_PASSWORD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  __KNOBB_MARK_BOOT_READY__?: () => void;
  __KNOBB_REPORT_BOOT_FAILURE__?: (reason?: string) => void;
}
