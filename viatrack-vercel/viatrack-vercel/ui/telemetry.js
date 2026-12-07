export const statusLabels = { moving: 'Em movimento', stopped: 'Parado', offline: 'Sem sinal' };

const seed = [
  { id:'vt-01', ownerId:'demo-client', name:'Fiat Fiorino', plate:'VT-001', area:'Pampulha', status:'moving', speed:48, x:.32, y:.31 },
  { id:'vt-02', ownerId:'demo-fleet', name:'VW Saveiro', plate:'VT-002', area:'Cidade Nova', status:'moving', speed:37, x:.71, y:.36 },
  { id:'vt-03', ownerId:'demo-fleet', name:'Fiat Strada', plate:'VT-003', area:'Centro', status:'stopped', speed:0, x:.54, y:.52 },
  { id:'vt-04', ownerId:'demo-fleet', name:'Renault Master', plate:'VT-004', area:'Barreiro', status:'offline', speed:null, x:.20, y:.72 },
  { id:'vt-05', ownerId:'demo-fleet', name:'Chevrolet Montana', plate:'VT-005', area:'Buritis', status:'moving', speed:29, x:.36, y:.66 },
  { id:'vt-06', ownerId:'demo-fleet', name:'Iveco Daily', plate:'VT-006', area:'Savassi', status:'stopped', speed:0, x:.66, y:.70 }
];

export const demoProfiles = { admin: { role:'admin' }, client:{ role:'client', ownerId:'demo-client' } };

export function visibleVehicles(vehicles, profile) {
  if (profile.role === 'admin') return vehicles;
  if (profile.role === 'client' && profile.ownerId) return vehicles.filter(vehicle => vehicle.ownerId === profile.ownerId);
  return [];
}

export function createDemoTelemetry(now = Date.now) {
  let updatedAt = now();
  let step = 0;
  let vehicles = seed.map(vehicle => ({
    ...vehicle, startX:vehicle.x,startY:vehicle.y,
    observedAt: updatedAt - (vehicle.status === 'offline' ? 26 * 60_000 : 0)
  }));
  let alerts = [
    { id:'a1', vehicleId:'vt-04', message:'Perda de comunicação', detail:'Última posição preservada no mapa.', time:updatedAt - 25 * 60_000 },
    { id:'a2', vehicleId:'vt-01', message:'Ignição ligada', detail:'Veículo iniciou um deslocamento na Pampulha.', time:updatedAt - 12 * 60_000 }
  ];
  let history = vehicles.flatMap(vehicle => [
    { vehicleId:vehicle.id, area:vehicle.area, time:vehicle.observedAt, status:vehicle.status },
    { vehicleId:vehicle.id, area:vehicle.area, time:vehicle.observedAt - 42 * 60_000, status:'stopped' }
  ]).sort((first, second) => second.time - first.time);
  return {
    snapshot(profile) {
      const scopedVehicles = visibleVehicles(vehicles, profile);
      const ids = new Set(scopedVehicles.map(vehicle => vehicle.id));
      return {
        updatedAt,
        vehicles: scopedVehicles.map(vehicle => ({ ...vehicle })),
        alerts: alerts.filter(alert => ids.has(alert.vehicleId)).map(alert => ({ ...alert })),
        history: history.filter(event => ids.has(event.vehicleId)).map(event => ({ ...event }))
      };
    },
    advance() {
      step += 1;
      updatedAt = now();
      vehicles = vehicles.map((vehicle, index) => {
        if (vehicle.status === 'offline') return vehicle;
        if (vehicle.status === 'stopped') return { ...vehicle, observedAt:updatedAt };
        const original = seed[index];
        return { ...vehicle, x:original.x + Math.sin(step * .65 + index) * .046,
          y:original.y + Math.sin(step * .56) * .033,
          speed:original.speed + (step * 7 + index) % 13 - 6, observedAt:updatedAt };
      });
      const samples = vehicles.filter(vehicle => vehicle.status === 'moving').map(vehicle => ({
        vehicleId:vehicle.id, area:vehicle.area, status:vehicle.status, time:updatedAt
      }));
      history = [...samples, ...history].slice(0, 180);
      if (step % 3 === 0) {
        alerts = [{ id:'run-' + step, vehicleId:'vt-01', message:'Posição recebida', detail:'Nova amostra de deslocamento na Pampulha.', time:updatedAt }, ...alerts].slice(0, 30);
      }
    }
  };
}
