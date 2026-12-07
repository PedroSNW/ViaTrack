import { cpSync, mkdirSync, writeFileSync } from 'node:fs';

const url = process.env.SUPABASE_URL?.trim();
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();

if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url ?? '') ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey ?? '')) {
  console.error('Configure SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY antes de gerar o site.');
  process.exit(1);
}

cpSync('ui', 'public', { recursive: true });
mkdirSync('public/api', { recursive: true });
writeFileSync('public/api/auth-config.json', JSON.stringify({ enabled: true, url, publishableKey }));
