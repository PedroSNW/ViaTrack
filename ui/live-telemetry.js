export const statusLabels = {
  moving: 'Em movimento', stopped: 'Parado', online: 'Online',
  offline: 'Sem comunicação recente', invalid: 'Posição inválida',
  unavailable: 'Localização indisponível', waiting: 'Aguardando primeira comunicação',
  unassigned: 'Aguardando vinculação'
};

export function operationalStatus(communication, position, now = Date.now()) {
  if (!communication) return 'waiting';
  if (now - Date.parse(communication.last_received_at) > 15 * 60_000) return 'offline';
  if (communication.fix_valid === false) return 'invalid';
  if (!position) return 'unavailable';
  if (position.movement !== null) return position.movement ? 'moving' : 'stopped';
  if (position.speed_kmh !== null) return position.speed_kmh > 0 ? 'moving' : 'stopped';
  return 'online';
}

export const conciseDate = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium'
});
export const displayDate = value => value ? conciseDate.format(new Date(value)) : 'Ainda sem registro';

export function rowsOf(result) {
  if (result.error) throw result.error;
  return result.data;
}

async function readPages(client, table, fields, order, customize = query => query) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const query = client.from(table).select(fields).order(order).range(offset, offset + 499);
    const page = rowsOf(await customize(query));
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

export const listFleetTable = readPages;

export function watchFleet(client, onChange) {
  let active = true;
  let running = false;
  let queued = false;
  let scheduled;
  let live = false;
  let error = false;
  let updatedAt = null;
  let rows = [];

  function snapshot() {
    return {
      vehicles: rows.map(row => ({ ...row, status: operationalStatus(row.communication, row.positionRecord) })),
      updatedAt, live, error
    };
  }

  async function refresh() {
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      const [assignments, positions, communications] = await Promise.all([
        readPages(client, 'tracker_assignments', 'integration_id,approved_at,vehicle:trackers(id,label,plate)', 'integration_id',
          query => query.not('tracker_id', 'is', null)),
        readPages(client, 'tracker_latest_positions', '*', 'integration_id'),
        readPages(client, 'tracker_communications', '*', 'integration_id')
      ]);
      const locations = new Map(positions.map(row => [row.integration_id, row]));
      const signals = new Map(communications.map(row => [row.integration_id, row]));
      rows = assignments.filter(row => row.vehicle).map(row => {
        const last = signals.get(row.integration_id);
        const position = locations.get(row.integration_id);
        const approvedAt = Date.parse(row.approved_at);
        const visiblePosition = position && Date.parse(position.gps_at) >= approvedAt &&
          Date.parse(position.received_at) >= approvedAt ? position : null;
        const communication = last && Date.parse(last.last_received_at) >= approvedAt ? {
          ...last, fix_valid: Date.parse(last.fix_at) >= approvedAt ? last.fix_valid : null,
          ignition: Date.parse(last.ignition_at) >= approvedAt ? last.ignition : null
        } : null;
        return {
          id: row.vehicle.id, integrationId: row.integration_id, approvedAt, name: row.vehicle.label,
          plate: row.vehicle.plate, positionRecord: visiblePosition, communication,
          position: visiblePosition ? { lat: visiblePosition.latitude, lng: visiblePosition.longitude } : null
        };
      });
      updatedAt = Date.now();
      error = false;
    } catch {
      rows = [];
      error = true;
    } finally {
      running = false;
      if (active) onChange(snapshot());
      if (active && queued) {
        queued = false;
        schedule();
      }
    }
  }

  function schedule() {
    if (!active || scheduled) return;
    scheduled = setTimeout(() => {
      scheduled = null;
      void refresh();
    }, 250);
  }

  const channel = client.channel('vehicle-telemetry-' + crypto.randomUUID());
  for (const table of ['tracker_assignments', 'tracker_latest_positions', 'tracker_communications']) {
    for (const event of ['INSERT', 'UPDATE']) {
      channel.on('postgres_changes', { event, schema: 'public', table }, schedule);
    }
  }
  channel.subscribe(status => {
    if (!active) return;
    live = status === 'SUBSCRIBED';
    schedule();
  });
  // Reconcile after reconnects and assignment removals that the former owner cannot read in Realtime.
  const reconcile = setInterval(schedule, 30_000);
  window.addEventListener('focus', schedule);
  return {
    refresh,
    dispose() {
      active = false;
      clearTimeout(scheduled);
      clearInterval(reconcile);
      window.removeEventListener('focus', schedule);
      void client.removeChannel(channel);
    }
  };
}

export async function readHistory(client, { integrationId, alerts = false, offset = 0 } = {}) {
  const limit = integrationId ? 500 : 50;
  let query = client.from('tracker_positions')
    .select('integration_id,gps_at,latitude,longitude,speed_kmh,fix_valid,motion_alarm')
    .order('gps_at', { ascending: false }).order('fingerprint').range(offset, offset + limit - 1);
  if (alerts) query = query.or('fix_valid.eq.false,motion_alarm.eq.true');
  else query = query.eq('fix_valid', true);
  if (integrationId) query = query.eq('integration_id', integrationId);
  return rowsOf(await query);
}
