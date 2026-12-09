const maxBytes = 1024 * 1024;
const maxMessages = 200;
const encoder = new TextEncoder();

function number(value, min = 0, max = Number.MAX_VALUE) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}
function integer(value, min, max) {
  return Number.isInteger(value) ? number(value, min, max) : null;
}
function boolean(value) {
  return typeof value === 'boolean' ? value : null;
}
function asTimestamp(value) {
  return new Date(value * 1000).toISOString();
}

export function normalizeMessage(message, now) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) return null;
  const imei = message.ident;
  const device = integer(message['device.id'], 1, 2147483647);
  const channel = integer(message['channel.id'], 1, 2147483647);
  const clockLimit = now / 1000 + 300;
  const gps = number(message.timestamp, 0, clockLimit);
  const received = number(message['server.timestamp'], 0, clockLimit);
  if (typeof imei !== 'string' || !/^[0-9]{15}$/.test(imei) || device === null ||
      channel === null || gps === null || received === null || gps > received + 300) return null;

  const latitude = number(message['position.latitude'], -90, 90);
  const longitude = number(message['position.longitude'], -180, 180);
  const hasCoordinates = Object.hasOwn(message, 'position.latitude') || Object.hasOwn(message, 'position.longitude');
  const declared = boolean(message['position.valid']);
  const fix = declared === false || hasCoordinates || declared === true
    ? declared !== false && latitude !== null && longitude !== null &&
      (declared === true || (declared === null && !Object.hasOwn(message, 'position.valid') &&
        (latitude !== 0 || longitude !== 0)))
    : null;

  return {
    imei, device_id: device, channel_id: channel,
    gps_at: asTimestamp(gps), received_at: asTimestamp(received), fix_valid: fix,
    latitude: fix ? latitude : null, longitude: fix ? longitude : null,
    speed_kmh: number(message['position.speed']),
    direction_deg: number(message['position.direction'], 0, 360),
    altitude_m: number(message['position.altitude'], -Number.MAX_VALUE),
    satellites: integer(message['position.satellites'], 0, 2147483647),
    ignition: boolean(message['engine.ignition.status']),
    movement: boolean(message['movement.status']),
    motion_alarm: boolean(message['motion.alarm']),
    battery_pct: number(message['battery.level'], 0, 100),
    battery_charging: boolean(message['battery.charging.status']),
    battery_v: number(message['battery.voltage']),
    external_v: number(message['external.powersource.voltage']),
    odometer_km: number(message['vehicle.mileage'])
  };
}

async function authentic(expected, supplied) {
  if (!supplied || supplied.length > 256) return false;
  const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
  const [expectedHash, suppliedHash] = await Promise.all([digest(expected), digest(supplied)]);
  let difference = 0;
  for (let i = 0; i < expectedHash.length; i++) difference |= expectedHash[i] ^ suppliedHash[i];
  return difference === 0;
}

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > maxBytes) return { status: 413 };
  if (!request.body) return { status: 400 };
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let body = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return { data: JSON.parse(body + decoder.decode()) };
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        return { status: 413 };
      }
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    await reader.cancel().catch(() => {});
    return { status: 400 };
  } finally {
    reader.releaseLock();
  }
}

export function makeHandler({ getSecret, persist, now = Date.now }) {
  return async request => {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    const supplied = request.headers.get('X-Viatrack-Secret');
    if (!supplied) return new Response(null, { status: 401 });
    const secret = getSecret();
    if (!secret) return new Response(null, { status: 503 });
    if (!await authentic(secret, supplied)) return new Response(null, { status: 401 });

    const { status, data } = await readBody(request);
    if (status) return new Response(null, { status });
    if (!Array.isArray(data)) return new Response(null, { status: 400 });
    if (data.length > maxMessages) return new Response(null, { status: 413 });
    const observedAt = now();
    const messages = data.map(message => normalizeMessage(message, observedAt)).filter(Boolean);
    try {
      const counts = messages.length ? await persist(messages) : { accepted: 0, duplicate: 0, unknown: 0 };
      return Response.json({ ...counts, malformed: data.length - messages.length });
    } catch {
      return new Response(null, { status: 503 });
    }
  };
}
