import { demoVehicleCard } from './demo-photos.js';
import { loadRegisteredVehicles } from './vehicle-photos.js';
import { prepareAuth } from './auth.js';
import { createDemoTelemetry, demoProfiles, statusLabels } from './telemetry.js';
import { fleetMap,releaseMap } from './map.js';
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
const readableTime = new Intl.DateTimeFormat('pt-BR', { timeZone:'America/Sao_Paulo', hour:'2-digit', minute:'2-digit', second:'2-digit' });
const readableDate = new Intl.DateTimeFormat('pt-BR', { timeZone:'America/Sao_Paulo', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
const source = createDemoTelemetry();
const state = { role:'client', page:'overview', selected:null, zoom:1, query:'' };
const pageDescriptions = {
  settings:['Configurações','Personalize sua conta e sua experiência na ViaTrack.','Personalize sua conta e sua experiência na ViaTrack.'],
  trackers:['Rastreadores','Cadastre os equipamentos vinculados à sua conta.','Consulte os equipamentos vinculados à sua conta.'],
  overview:['Visão geral','Acompanhe a localização e o status da sua frota em um só lugar.','Acompanhe a localização e o status do veículo vinculado à sua conta.'],
  vehicles:['Veículos','Consulte a identificação, o status e a última posição dos veículos.','Consulte a identificação, o status e a última posição do seu veículo.'],
  history:['Histórico','Consulte os registros de posição e status da frota.','Consulte os registros de posição e status do seu veículo.'],
  alerts:['Alertas','Acompanhe os eventos de operação dos veículos.','Acompanhe os eventos de operação do seu veículo.']
};
let snapshot;
let account;
let closeSettings;
let closeMenus = [];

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
  mobileMenu(false);
  render();
}

function filteredVehicles() {
  const search = state.query.trim().toLocaleLowerCase('pt-BR');
  return snapshot.vehicles.filter(v => [v.name,v.plate,v.area].some(value => value.toLocaleLowerCase('pt-BR').includes(search)));
}

function statusBadge(status) {
  return '<span class="state-label ' + status + '">' + icon(status) + statusLabels[status] + '</span>';
}

function renderVehicleList() {
  const rows = filteredVehicles();
  byId('vehicle-list').innerHTML = rows.length ? rows.map(v =>
    '<button type="button" class="vehicle-row ' + (state.selected === v.id ? 'selected' : '') + '" data-select="' + v.id + '" aria-pressed="' + (state.selected === v.id) + '">' +
    '<span class="vehicle-icon ' + v.status + '">' + icon('car') + '</span><span class="vehicle-info"><strong>' + v.name + '</strong><small>' + v.plate + ' · ' + v.area + '</small></span>' +
    '<span class="vehicle-state">' + statusBadge(v.status) + '<small>' + (v.speed === null ? 'Última posição' : v.speed + ' km/h') + '</small></span></button>'
  ).join('') : '<p class="empty">Nenhum veículo encontrado.</p>';
  byId('marker-counter').textContent = rows.length === 1 ? '1 veículo' : rows.length + ' veículos';
}

function renderMap(focus=false){
  const element=byId('map');if(!element)return;
  fleetMap(element,filteredVehicles(),state.selected,icon,id=>{
    state.selected=id;renderVehicleList();renderMap(true);
  },focus);
}

function renderOverview() {
  byId('content').append(byId('overview-template').content.cloneNode(true));
  const metrics = [
    ['Veículos','car',snapshot.vehicles.length,'Veículos vinculados'],
    ['Em movimento','moving',snapshot.vehicles.filter(v => v.status === 'moving').length,'Ignição e deslocamento'],
    ['Parados','stopped',snapshot.vehicles.filter(v => v.status === 'stopped').length,'Sem deslocamento'],
    ['Sem sinal','offline',snapshot.vehicles.filter(v => v.status === 'offline').length,'Última posição registrada']
  ];
  byId('metrics').innerHTML = metrics.map(([title,key,value,caption]) =>
    '<article class="metric"><p class="metric-title">' + title + '</p><strong>' + value + '</strong><span class="metric-icon ' + key + '">' + icon(key) + '</span><small>' + caption + '</small></article>'
  ).join('');
  byId('vehicle-search').value = state.query;
  if (state.role === 'client') byId('fleet-title').textContent = 'Meu veículo';
  byId('updated-at').textContent = 'Atualizado às ' + readableTime.format(snapshot.updatedAt) + ' (Brasília)';
  renderVehicleList();
  renderMap();

}

const tables = {
  history: { headers:['Veículo','Região','Status','Registro (Brasília)'], title:'Registros de posição', empty:'Nenhum registro disponível.' },
  alerts: { headers:['Evento','Veículo','Descrição','Registro (Brasília)'], title:'Eventos registrados', empty:'Nenhum alerta disponível.' }
};

function renderTableRows() {
  const table = tables[state.page];
  const names = new Map(snapshot.vehicles.map(v => [v.id,v.name]));
  let rows;
  if (state.page === 'history') {
    rows = snapshot.history.map(event => [names.get(event.vehicleId),event.area,statusBadge(event.status),readableDate.format(event.time)]);
  } else {
    rows = snapshot.alerts.map(event => [event.message,names.get(event.vehicleId),event.detail,readableDate.format(event.time)]);
  }
  byId('table-body').innerHTML = rows.length ?
    rows.map(row => '<tr>' + row.map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') :
    '<tr><td colspan="' + table.headers.length + '">' + table.empty + '</td></tr>';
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
  for (const vehicle of snapshot.vehicles) {
    grid.insertAdjacentHTML('beforeend', demoVehicleCard(
      vehicle, statusBadge(vehicle.status), readableDate.format(vehicle.observedAt)
    ));
    grid.lastElementChild.dataset.vehicleSearch = [vehicle.name, vehicle.plate, vehicle.area].join(' ');
  }
  byId('vehicle-search').value = state.query;
  filterVehicleCards();
  void loadRegisteredVehicles(grid, byId('vehicle-catalog-status'), filterVehicleCards);
}

function renderTable() {
  const table = tables[state.page];
  byId('content').innerHTML = '<section class="panel page-panel"><div class="panel-heading"><h2>' + table.title + '</h2></div>' +
    '<div class="table-wrap" tabindex="0" aria-label="' + table.title + '"><table class="data-table"><thead><tr>' +
    table.headers.map(title => '<th scope="col">' + title + '</th>').join('') + '</tr></thead><tbody id="table-body"></tbody></table></div></section>';
  renderTableRows();
}

function render() {
  closeSettings?.();
  closeSettings = null;
  releaseMap();
  snapshot = source.snapshot(demoProfiles[state.role]);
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
  byId('alert-count').textContent = snapshot.alerts.length;
  document.querySelectorAll('[data-page]').forEach(button => {
    if (button.dataset.page === state.page) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  byId('content').replaceChildren();
  if (state.page === 'settings') closeSettings = showSettings(byId('content'), state.category, account);
  else if (state.page === 'overview') renderOverview();
  else if(state.page==='trackers')showRegistry(byId('content'), state.role);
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
  if (button.dataset.select) {
    const selector = '.' + (button.classList.contains('map-marker') ? 'map-marker' : 'vehicle-row') + '[data-select="' + button.dataset.select + '"]';
    state.selected = state.selected === button.dataset.select ? null : button.dataset.select;
    renderVehicleList();
    renderMap(true);
    document.querySelector(selector)?.focus({preventScroll:true});
    if (state.selected) announce('Veículo localizado no mapa.');
  }
  if (button.dataset.locate) {
    state.selected = button.dataset.locate;
    state.zoom = 1;
    changePage('overview', true);
    renderMap(true);
    announce('Veículo localizado no mapa.');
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
byId('refresh').addEventListener('click',() => {
  source.advance();
  render();
  announce('Atualizado às ' + readableTime.format(snapshot.updatedAt) + '.');
});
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
  closeMenus.forEach(close => close());
  closeSettings?.();
  closeSettings = null;
  account?.dispose();
  releaseMap();
  byId('content').replaceChildren();
  byId('announcement').textContent = '';
  const store = account = accountStore(client,user,role,storageKey);
  state.role = role;
  state.selected = null;
  closeMenus = ['panel-account','sidebar-account'].map(id => mountAccountMenu(byId(id),store));
  await Promise.race([store.ready,new Promise(resolve => setTimeout(resolve,900))]);
  if (store === account && !document.querySelector('.shell').hidden) changePage(readRoute());
});
