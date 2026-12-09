import { makeHandler } from './handler.mjs';

Deno.serve(makeHandler({
  getSecret: () => Deno.env.get('FLESPI_WEBHOOK_SECRET'),
  async persist(messages: unknown[]) {
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) throw new Error('Database credentials unavailable');
    const response = await fetch(url + '/rest/v1/rpc/ingest_flespi_telemetry', {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('Telemetry transaction failed');
    }
    return await response.json();
  }
}));
