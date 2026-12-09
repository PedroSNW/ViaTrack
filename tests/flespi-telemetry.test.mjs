import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeHandler, normalizeMessage } from '../supabase/functions/flespi-ingest/handler.mjs';
import { operationalStatus } from '../ui/live-telemetry.js';

const now = Date.parse('2026-12-09T12:00:00Z');
const message = {
  ident: '000000000000001', 'device.id': 2147483000, 'channel.id': 2147483001,
  timestamp: now / 1000 - 1, 'server.timestamp': now / 1000 - 0.3,
  'position.latitude': 0, 'position.longitude': -42, 'position.valid': true,
  'position.speed': 0, 'position.direction': 0, 'position.altitude': -5, 'position.satellites': 0,
  'engine.ignition.status': false, 'external.powersource.voltage': 0, 'battery.level': 0, 'vehicle.mileage': 0
};

function request(body, secret = 'test-secret') {
  return new Request('https://example.invalid/flespi-ingest', {
    method: 'POST', headers: secret === null ? {} : { 'X-Viatrack-Secret': secret }, body
  });
}

test('authenticates before parsing or persisting and fails closed when secret is missing', async () => {
  const noWrites = () => assert.fail('Unexpected database call');
  const handler = makeHandler({ getSecret: () => 'test-secret', persist: noWrites });
  assert.equal((await handler(request('not-json', null))).status, 401);
  assert.equal((await handler(request('not-json', 'bad-secret'))).status, 401);
  assert.equal((await handler(new Request('https://example.invalid'))).status, 405);
  const offline = makeHandler({ getSecret: () => undefined, persist: noWrites });
  assert.equal((await offline(request('[]'))).status, 503);
});

test('normalizes actual Flespi fields without coercion or loss of zero and false', () => {
  const fix = normalizeMessage(message, now);
  assert.deepEqual([
    fix.imei, fix.latitude, fix.speed_kmh, fix.direction_deg, fix.altitude_m, fix.satellites,
    fix.ignition, fix.battery_pct, fix.external_v, fix.odometer_km, fix.gps_at, fix.received_at
  ], ['000000000000001', 0, 0, 0, -5, 0, false, 0, 0, 0, '2026-12-09T11:59:59.000Z', '2026-12-09T11:59:59.700Z']);
  assert.equal(fix.movement, null);
  assert.equal(normalizeMessage({ ...message, ident: 1 }, now), null);
  assert.equal(normalizeMessage({ ...message, 'device.id': undefined }, now), null);
  assert.equal(normalizeMessage({ ...message, timestamp: now }, now), null);
  assert.equal(normalizeMessage({ ...message, 'position.valid': false }, now).latitude, null);
  assert.equal(normalizeMessage({ ...message, 'position.latitude': 91 }, now).fix_valid, false);
  assert.equal(normalizeMessage({ ...message, 'position.latitude': '0' }, now).fix_valid, false);
  const heartbeat = normalizeMessage({
    ident: message.ident, 'device.id': message['device.id'], 'channel.id': message['channel.id'],
    timestamp: message.timestamp, 'server.timestamp': message['server.timestamp'], 'engine.ignition.status': false
  }, now);
  assert.equal(heartbeat.fix_valid, null);
  assert.equal(heartbeat.ignition, false);
  const noFlag = { ...message };
  delete noFlag['position.valid'];
  assert.equal(normalizeMessage(noFlag, now).fix_valid, true);
  assert.equal(normalizeMessage({ ...noFlag, 'position.longitude': 0 }, now).fix_valid, false);
});

test('acknowledges batches with permanent rejections and retries persistence failures', async () => {
  const handler = makeHandler({
    getSecret: () => 'test-secret', now: () => now,
    persist: async messages => {
      assert.equal(messages.length, 2);
      assert.equal(messages[1].latitude, null);
      return { accepted: 1, duplicate: 0, unknown: 1 };
    }
  });
  const batch = JSON.stringify([message, { ...message, 'device.id': 1, 'position.valid': false }, null]);
  const result = await handler(request(batch));
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { accepted: 1, duplicate: 0, unknown: 1, malformed: 1 });
  assert.equal((await handler(request('{}'))).status, 400);
  assert.equal((await handler(request('['))).status, 400);
  assert.equal((await handler(request(JSON.stringify(new Array(201).fill(null))))).status, 413);
  assert.equal((await handler(request(' '.repeat(1024 * 1024 + 1)))).status, 413);
  const unavailable = makeHandler({ getSecret: () => 'test-secret', now: () => now, persist: async () => { throw Error(); } });
  assert.equal((await unavailable(request(batch))).status, 503);
});

test('derives operational states from real communication and movement', () => {
  const signal = { last_received_at: new Date(now).toISOString(), fix_valid: true };
  const gps = { movement: null, speed_kmh: 0 };
  assert.equal(operationalStatus(null, null, now), 'waiting');
  assert.equal(operationalStatus(signal, null, now), 'unavailable');
  assert.equal(operationalStatus(signal, gps, now), 'stopped');
  assert.equal(operationalStatus(signal, { ...gps, speed_kmh: 10 }, now), 'moving');
  assert.equal(operationalStatus(signal, { ...gps, speed_kmh: null }, now), 'online');
  assert.equal(operationalStatus({ ...signal, fix_valid: false }, gps, now), 'invalid');
  assert.equal(operationalStatus(signal, gps, now + 16 * 60_000), 'offline');
});
