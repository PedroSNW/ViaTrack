
let pending;
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
export function openSession() {
  pending ??= (async () => {
    const response = await fetch('/api/auth-config.json');
    if (!response.ok) throw new Error('Configuração indisponível');
    const config = await response.json();
    if (!config.enabled) throw new Error('Acesso indisponível');
    if (!window.supabase) await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/supabase-sdk.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    const storageKey = 'sb-' + new URL(config.url).hostname.split('.')[0] + '-auth-token';
    const client = window.supabase.createClient(config.url, config.publishableKey, { auth: { flowType:'pkce', storageKey } });
    return { client, storageKey };
  })();
  return pending;
}

