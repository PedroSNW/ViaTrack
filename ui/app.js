import { loadRegisteredVehicles } from './vehicle-photos.js';
import { prepareAuth } from './auth.js';
import { displayDate, readHistory, statusLabels, watchFleet } from './live-telemetry.js';
import { mountTrackerAdmin } from './tracker-admin.js';
import { fleetMap,releaseMap } from './openstreetmap.js';
import { showRegistry } from './registry.js';
import { accountStore, preferences } from './account-store.js';
import { glyph, mountAccountMenu } from './account-menu.js';
import { categories, showSettings } from './settings.js';

const icons = {
  locate:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  building:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 21v-4h6v4M8 8h1m6 0h1m-8 4h1m6 0h1"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  car:'<path d="m5 11 1.6-4.6A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.4L19 11m-14 5v3m14-3v3M3 14a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2H3zM7 13.6h.01m10 0h.01"/>',
  history:'<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7m2-3v5l3 2"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  chevronRight:'<path d="m9 6 6 6-6 6"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  users:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-15a3 3 0 0 1 0 6m3 9v-2a4 4 0 0 0-2-3.5"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5m-4-2a7 7 0 0 1 12-4l3 6M4 12l3 6a7 7 0 0 0 12-4"/>',
  moving:'<path d="M4 16a8 8 0 1 1 16 0m-8 0 4-5M4 16h3m10 0h3"/>',
  stopped:'<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  offline:'<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0m-4 4h.01M3 3l18 18"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
const hydrateIcons = root => root.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
const byId = id => document.getElementById(id);

const state = { role:'client', page:'overview', selected:null, query:'' };
const pageDescriptions = {
  settings:['Configurações','Personalize sua conta e sua experiência na ViaTrack.','Personalize sua conta e sua experiência na ViaTrack.'],
  trackers:['Rastreadores','Cadastre equipamentos físicos e aprove vínculos a veículos.','Consulte os equipamentos vinculados à sua conta.'],
  overview:['Visão geral','Acompanhe a localização e o status da sua frota em um só lugar.','Acompanhe a localização e o status do veículo vinculado à sua conta.'],
  vehicles:['Veículos','Consulte a identificação, o status e a última posição dos veículos.','Consulte a identificação, o status e a última posição do seu veículo.'],
  history:['Histórico','Consulte os registros de posição e status da frota.','Consulte os registros de posição e status do seu veículo.'],
  alerts:['Alertas','Acompanhe os eventos de operação dos veículos.','Acompanhe os eventos de operação do seu veículo.']
};
let snapshot = { vehicles: [], updatedAt: null, live: false, error: false };
let fleet;
let database;
let closeAdmin;
let route = [];
let showPath = false;
let pathRequest = 0;
let historyRequest = 0;
let historyOffset = 0;
let account;
let closeSettings;
let closeMenu;

function readRoute() {
  const [page, category] = location.hash.slice(1).split('/');
  const routes = {dashboard:'overview',veiculos:'vehicles',historico:'history',alertas:'alerts',rastreadores:'trackers',configuracoes:'settings'};
  state.category = Object.hasOwn(categories,category) ? category : 'perfil';
  return Object.hasOwn(routes,page) ? routes[page] : preferences.values.start;
}


function announce(message) {
  byId('announcement').textContent = message;
}

function mobileMenu(open) {
  byId('sidebar').classList.toggle('open',open);
  byId('menu-toggle').setAttribute('aria-expanded',String(open));
  byId('menu-toggle').setAttribute('aria-label',open ? 'Fechar menu' : 'Abrir menu');
}

function changePage(page, push = false) {
  if (push) {
    const hashes = {overview:'dashboard',vehicles:'veiculos',history:'historico',alerts:'alertas',trackers:'rastreadores'};
    if (hashes[page] && location.hash !== '#' + hashes[page]) history.pushState(null,'','#' + hashes[page]);
  }
  state.page = page;
  state.query = '';
  historyOffset = 0;
  showPath = false;
  ++pathRequest;
  route = [];
  mobileMenu(false);
  render();
}

function filteredVehicles() {
  const search = state.query.trim().toLocaleLowerCase('pt-BR');
  return snapshot.vehicles.filter(v => [v.name, v.plate].some(value => value.toLocaleLowerCase('pt-BR').includes(search)));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function statusBadge(status) {
  const mark = ['moving', 'stopped', 'offline'].includes(status) ? status : 'locate';
  return '<span class="state-label ' + status + '">' + icon(mark) + statusLabels[status] + '</span>';
}

function selectedVehicle() {
  return snapshot.vehicles.find(vehicle => vehicle.id === state.selected);
}

function renderVehicleList() {
  const rows = filteredVehicles();
  const list = byId('vehicle-list');
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.select : null;
  list.innerHTML = rows.length ? rows.map(v =>
    '<button type="button" class="vehicle-row ' + (state.selected === v.id ? 'selected' : '') + '" data-select="' + v.id + '" aria-pressed="' + (state.selected === v.id) + '">' +
    '<span class="vehicle-icon ' + v.status + '">' + icon('car') + '</span><span class="vehicle-info"><strong>' + escapeHtml(v.name) +
    '</strong><small>' + escapeHtml(v.plate || 'Placa não informada') + '</small></span>' +
    '<span class="vehicle-state">' + statusBadge(v.status) + '<small>' +
    (v.positionRecord?.speed_kmh == null ? 'Velocidade indisponível' : v.positionRecord.speed_kmh + ' km/h') + '</small></span></button>'
  ).join('') : '<p class="empty">' + (snapshot.error ? 'Localizações temporariamente indisponíveis.' :
    snapshot.updatedAt ? 'Nenhum veículo vinculado encontrado.' : 'Consultando veículos…') + '</p>';
  if (focused) list.querySelector('[data-select="' + focused + '"]')?.focus({ preventScroll: true });
  const count = rows.filter(v => v.position).length;
  byId('marker-counter').textContent = count === 1 ? '1 no mapa' : count + ' no mapa';
}

function renderMap(focus = false) {
  const element = byId('map');
  if (!element) return;
  const rows = filteredVehicles().map(v => ({ ...v, statusLabel: statusLabels[v.status] }));
  fleetMap(element, rows, state.selected, icon, id => selectVehicle(id, true), focus,
    rows.some(row => row.id === state.selected) ? route : []);
}

function renderSelected() {
  const vehicle = selectedVehicle();
  const detail = byId('fleet-detail');
  detail.hidden = !vehicle;
  if (!vehicle) return;
  const position = vehicle.positionRecord;
  const signal = vehicle.communication;
  const ignition = signal?.ignition == null ? 'Indisponível' : signal.ignition ? 'Ligada' : 'Desligada';
  byId('fleet-detail-name').textContent = vehicle.name;
  byId('fleet-detail-values').innerHTML = [
    ['Última comunicação', displayDate(signal?.last_received_at)],
    ['Horário GPS', displayDate(position?.gps_at)],
    ['Velocidade', position?.speed_kmh == null ? 'Indisponível' : position.speed_kmh + ' km/h'],
    ['Direção', position?.direction_deg == null ? 'Indisponível' : position.direction_deg + '°'],
    ['Ignição', ignition]
  ].map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + escapeHtml(value) + '</dd></div>').join('');
  byId('toggle-path').disabled = !vehicle.position;
  byId('toggle-path').textContent = showPath ? 'Ocultar trajeto' : 'Mostrar trajeto';
  byId('toggle-path').setAttribute('aria-pressed', String(showPath));
}

async function refreshPath() {
  const vehicle = selectedVehicle();
  const request = ++pathRequest;
  if (!vehicle?.position || !showPath) return;
  const notice = byId('path-status');
  if (!notice) return;
  notice.textContent = 'Consultando histórico…';
  try {
    const points = await readHistory(database, { integrationId: vehicle.integrationId });
    if (request !== pathRequest || !notice.isConnected) return;
    route = points.reverse().map(point => [point.latitude, point.longitude]);
    notice.textContent = points.length > 1 ? points.length + ' pontos GPS registrados' :
      'São necessários dois pontos GPS para exibir o trajeto.';
    renderMap();
  } catch {
    if (request !== pathRequest || !notice.isConnected) return;
    route = [];
    notice.textContent = 'Não foi possível consultar o trajeto.';
    renderMap();
  }
}

function selectVehicle(id, focus) {
  if (id !== state.selected) {
    showPath = false;
    ++pathRequest;
    route = [];
    byId('path-status').textContent = '';
  }
  state.selected = id;
  renderVehicleList();
  renderSelected();
  renderMap(focus);
  const vehicle = selectedVehicle();
  if (vehicle) announce(vehicle.position ? 'Veículo localizado no mapa.' : statusLabels[vehicle.status] + '.');
}

function updateOverview() {
  const metrics = [
    ['Veículos', 'car', snapshot.vehicles.length, 'Vínculos aprovados'],
    ['Em movimento', 'moving', snapshot.vehicles.filter(v => v.status === 'moving').length, 'Movimento ou velocidade registrados'],
    ['Parados', 'stopped', snapshot.vehicles.filter(v => v.status === 'stopped').length, 'Última posição sem deslocamento'],
    ['Sem comunicação', 'offline', snapshot.vehicles.filter(v => v.status === 'offline').length, 'Mais de 15 min desde a última mensagem']
  ];
  byId('metrics').innerHTML = metrics.map(([title, key, value, caption]) =>
    '<article class="metric"><p class="metric-title">' + title + '</p><strong>' + value + '</strong><span class="metric-icon ' + key + '">' + icon(key) + '</span><small>' + caption + '</small></article>'
  ).join('');
  byId('updated-at').textContent = snapshot.error ? 'Falha ao consultar telemetria' : snapshot.updatedAt ?
    'Consulta às ' + displayDate(snapshot.updatedAt) + ' (Brasília)' : 'Carregando telemetria…';
  byId('live-status').textContent = snapshot.live && !snapshot.error ? 'Atualização em tempo real' : 'Tempo real indisponível';
  if (!selectedVehicle()) {
    state.selected = null;
    route = [];
    showPath = false;
    ++pathRequest;
    byId('path-status').textContent = '';
  }
  renderVehicleList();
  renderSelected();
  renderMap();
}

function renderOverview() {
  byId('content').append(byId('overview-template').content.cloneNode(true));
  byId('vehicle-search').value = state.query;
  if (state.role === 'client') byId('fleet-title').textContent = 'Meus veículos';
  byId('toggle-path').onclick = () => {
    showPath = !showPath;
    renderSelected();
    if (showPath) void refreshPath();
    else {
      ++pathRequest;
      route = [];
      byId('path-status').textContent = '';
      renderMap();
    }
  };
  updateOverview();
}

const tables = {
  history: { headers: ['Veículo', 'Localização', 'Velocidade', 'Horário GPS (Brasília)'], title: 'Registros de posição',
    empty: 'Nenhuma posição registrada.' },
  alerts: { headers: ['Veículo', 'Evento', 'Horário (Brasília)'], title: 'Eventos registrados', empty: 'Nenhum alerta disponível.' }
};

async function renderTableRows() {
  const table = tables[state.page];
  const alerts = state.page === 'alerts';
  const body = byId('table-body');
  const request = ++historyRequest;
  try {
    const data = await readHistory(database, { alerts, offset: historyOffset });
    if (request !== historyRequest || !body.isConnected) return;
    const names = new Map(snapshot.vehicles.map(v => [v.integrationId, v.name]));
    const rows = data.map(row => {
      const name = names.get(row.integration_id) || 'Veículo vinculado';
      return alerts ? [name, row.motion_alarm ? 'Alarme de movimento' : 'Posição inválida', displayDate(row.gps_at)] :
        [name, row.latitude.toFixed(5) + ', ' + row.longitude.toFixed(5),
          row.speed_kmh == null ? 'Indisponível' : row.speed_kmh + ' km/h', displayDate(row.gps_at)];
    });
    body.innerHTML = rows.length ? rows.map(row => '<tr>' + row.map(value => '<td>' + escapeHtml(value) + '</td>').join('') + '</tr>').join('') :
      '<tr><td colspan="' + table.headers.length + '">' + table.empty + '</td></tr>';
    byId('history-next').disabled = data.length < 50;
    byId('history-prev').disabled = historyOffset === 0;
    if (alerts && historyOffset === 0) byId('alert-count').textContent = data.length === 50 ? '50+' : String(data.length);
  } catch {
    if (request !== historyRequest || !body.isConnected) return;
    body.innerHTML = '<tr><td colspan="' + table.headers.length + '">Não foi possível carregar os registros.</td></tr>';
  }
}

function filterVehicleCards() {
  const grid = byId('vehicle-cards');
  const query = state.query.trim().toLocaleLowerCase('pt-BR');
  let matches = 0;
  for (const card of grid.children) {
    card.hidden = !card.dataset.vehicleSearch.toLocaleLowerCase('pt-BR').includes(query);
    if (!card.hidden) matches += 1;
  }
  byId('vehicle-empty').hidden = matches > 0;
}

function renderVehicles() {
  byId('content').innerHTML = '<section class="panel vehicle-gallery">' +
    '<label class="search demo-vehicle-search">' + icon('search') +
    '<input id="vehicle-search" type="search" placeholder="Buscar veículo, placa ou identificação" aria-label="Buscar veículo, placa ou identificação"></label>' +
    '<p id="vehicle-catalog-status" role="status"></p>' +
    '<div class="vehicle-gallery-grid" id="vehicle-cards"></div>' +
    '<p class="empty" id="vehicle-empty" hidden>Nenhum veículo encontrado.</p></section>';
  const grid = byId('vehicle-cards');
  byId('vehicle-search').value = state.query;
  filterVehicleCards();
  void loadRegisteredVehicles(grid, byId('vehicle-catalog-status'), () => {
    filterVehicleCards();
    updateVehicleCards();
  });
}

function updateVehicleCards() {
  const fleetById = new Map(snapshot.vehicles.map(vehicle => [vehicle.id, vehicle]));
  for (const card of byId('vehicle-cards').children) {
    const vehicle = fleetById.get(card.dataset.vehicleId);
    card.querySelector('.demo-vehicle-status').textContent = snapshot.error ? 'Telemetria indisponível' :
      vehicle ? statusLabels[vehicle.status] : 'Aguardando vinculação';
    card.querySelector('[data-locate]').hidden = !vehicle?.position;
  }
}

function renderTable() {
  const table = tables[state.page];
  byId('content').innerHTML = '<section class="panel page-panel"><div class="panel-heading"><h2>' + table.title + '</h2></div>' +
    '<div class="table-wrap" tabindex="0" aria-label="' + table.title + '"><table class="data-table"><thead><tr>' +
    table.headers.map(title => '<th scope="col">' + title + '</th>').join('') + '</tr></thead><tbody id="table-body"></tbody></table></div>' +
    '<div class="history-actions"><button type="button" class="button" id="history-prev" disabled>Anterior</button>' +
    '<button type="button" class="button" id="history-next" disabled>Próxima</button>' +
    '<button type="button" class="button" id="history-refresh">Atualizar registros</button></div></section>';
  function paginate(delta) {
    historyOffset += delta;
    byId('history-prev').disabled = byId('history-next').disabled = true;
    void renderTableRows();
  }
  byId('history-prev').onclick = () => paginate(-50);
  byId('history-next').onclick = () => paginate(50);
  byId('history-refresh').onclick = () => { void renderTableRows(); };
  void renderTableRows();
}

function render() {
  closeSettings?.();
  closeSettings = null;
  closeAdmin?.();
  closeAdmin = null;
  releaseMap();
  const client = state.role === 'client';
  const [name,adminDescription,clientDescription] = pageDescriptions[state.page];
  const title = client && state.page === 'vehicles' ? 'Meu veículo' : name;
  byId('title').textContent = title;
  byId('breadcrumb').textContent = title;
  byId('subtitle').textContent = client ? clientDescription : adminDescription;
  byId('vehicles-label').textContent = client ? 'Meu veículo' : 'Veículos';
  const vehiclesButton = byId('vehicles-label').parentElement;
  vehiclesButton.title = byId('vehicles-label').textContent;
  vehiclesButton.setAttribute('aria-label',vehiclesButton.title);
  document.querySelectorAll('[data-page]').forEach(button => {
    if (button.dataset.page === state.page) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  byId('content').replaceChildren();
  if (state.page === 'settings') closeSettings = showSettings(byId('content'), state.category, account);
  else if (state.page === 'overview') renderOverview();
  else if (state.page === 'trackers') {
    const content = byId('content');
    const registry = document.createElement('div');
    content.append(registry);
    void showRegistry(registry, state.role);
    if (!client) closeAdmin = mountTrackerAdmin(content, database);
  }
  else if (state.page === 'vehicles') renderVehicles();
  else renderTable();
  byId('refresh').hidden=state.page!=='overview';
  hydrateIcons(byId('content'));
}

document.addEventListener('click',event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.page || button.dataset.open) {
    changePage(button.dataset.page || button.dataset.open, true);
    byId('title').setAttribute('tabindex','-1');
    byId('title').focus();
  }
  if (button.dataset.select) selectVehicle(button.dataset.select, true);
  if (button.dataset.locate) {
    changePage('overview', true);
    selectVehicle(button.dataset.locate, true);
  }

});
byId('content').addEventListener('input',event => {
  if (event.target.id !== 'vehicle-search') return;
  state.query = event.target.value;
  if (state.page === 'overview') {
    renderVehicleList();
    renderMap();
  } else if (state.page === 'vehicles') filterVehicleCards();
});
byId('refresh').addEventListener('click', () => { void fleet?.refresh(); });
byId('menu-toggle').addEventListener('click',() => mobileMenu(!byId('sidebar').classList.contains('open')));
document.addEventListener('keydown',event => {
  if (event.key === 'Escape' && byId('sidebar').classList.contains('open')) {
    mobileMenu(false);
    byId('menu-toggle').focus();
  }
});
document.addEventListener('click',event => {
  if (byId('sidebar').classList.contains('open') && !event.target.closest('#sidebar, #menu-toggle')) mobileMenu(false);
});

hydrateIcons(document);
for (const hint of document.querySelectorAll('#sidebar [data-lucide]')) hint.innerHTML = glyph(hint.dataset.lucide);
for (const button of document.querySelectorAll('#sidebar button[data-page]')) {
  const label = button.textContent.trim().replace(/\d+$/,'');
  button.title = label;
  button.setAttribute('aria-label',label);
}
function onRoute() {
  if (!account) return;
  const page = readRoute();
  changePage(page);
  const heading = page === 'settings' ? byId('settings-title') : byId('title');
  heading.setAttribute('tabindex','-1');
  heading.focus();
}
window.addEventListener('hashchange',onRoute);
await prepareAuth(async (role,user,client,storageKey) => {
  closeMenu?.();
  closeAdmin?.();
  fleet?.dispose();
  closeSettings?.();
  closeSettings = null;
  account?.dispose();
  releaseMap();
  byId('content').replaceChildren();
  byId('announcement').textContent = '';
  const store = account = accountStore(client,user,role,storageKey);
  state.role = role;
  state.selected = null;
  database = client;
  snapshot = { vehicles: [], updatedAt: null, live: false, error: false };
  byId('alert-count').textContent = '';
  fleet = watchFleet(client, next => {
    const previousGps = selectedVehicle()?.positionRecord?.gps_at;
    snapshot = next;
    if (byId('map')) {
      updateOverview();
      if (showPath && previousGps !== selectedVehicle()?.positionRecord?.gps_at) void refreshPath();
    } else if (byId('vehicle-cards')) updateVehicleCards();
    else if (byId('table-body') && historyOffset === 0) void renderTableRows();
  });
  void fleet.refresh();
  closeMenu = mountAccountMenu(byId('panel-account'),store);
  await Promise.race([store.ready,new Promise(resolve => setTimeout(resolve,900))]);
  if (store === account && !document.querySelector('.shell').hidden) changePage(readRoute());
});
