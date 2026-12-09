const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
};

function reply(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, {});
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return reply(401, {});
  const url = Deno.env.get('SUPABASE_URL');
  const apikey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !apikey) return reply(503, {});
  const authHeaders = { Authorization: authorization, apikey };
  try {
    const admin = await fetch(url + '/rest/v1/rpc/is_viatrack_administrator', {
      method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: '{}', signal: AbortSignal.timeout(5000)
    });
    if (!admin.ok || await admin.json() !== true) return reply(403, {});
    const token = Deno.env.get('FLESPI_API_TOKEN');
    if (!token) return reply(200, { state: 'pending' });
    const id = new URL(request.url).searchParams.get('integration_id');
    if (!id) return reply(200, { state: 'configured' });
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return reply(400, {});
    const registry = await fetch(url + '/rest/v1/tracker_integrations?id=eq.' + id + '&select=imei,flespi_device_id', {
      headers: authHeaders, signal: AbortSignal.timeout(5000)
    });
    if (!registry.ok) return reply(503, {});
    const [equipment] = await registry.json();
    if (!equipment) return reply(404, {});
    const result = await fetch('https://flespi.io/gw/devices/' + equipment.flespi_device_id + '?fields=id,configuration', {
      headers: { Authorization: 'FlespiToken ' + token },
      redirect: 'error', signal: AbortSignal.timeout(8000)
    });
    if (result.status === 404) return reply(200, { state: 'not_found' });
    if (!result.ok) return reply(502, {});
    const { result: devices } = await result.json();
    const [device] = devices ?? [];
    if (!device) return reply(200, { state: 'not_found' });
    return reply(200, { state: device.id === equipment.flespi_device_id &&
      device.configuration?.ident === equipment.imei ? 'verified' : 'mismatch' });
  } catch {
    return reply(502, {});
  }
});
