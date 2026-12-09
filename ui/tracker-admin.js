import { displayDate, listFleetTable, operationalStatus, rowsOf, statusLabels } from './live-telemetry.js';

const checks = {
  pending: 'API Flespi aguardando token',
  configured: 'Token configurado',
  verified: 'IMEI confirmado pela API',
  mismatch: 'IMEI divergente no Flespi',
  not_found: 'Equipamento não encontrado no Flespi'
};

const fields = [
  ['imei', 'IMEI', 'text', 'inputmode="numeric" pattern="[0-9]{15}" maxlength="15"'],
  ['manufacturer', 'Fabricante', 'text', 'maxlength="100"'],
  ['model', 'Modelo', 'text', 'maxlength="100"'],
  ['protocol', 'Protocolo', 'text', 'maxlength="50" value="thingsys"'],
  ['flespi_device_id', 'ID do dispositivo Flespi', 'number', 'min="1" max="2147483647"'],
  ['channel_id', 'ID do canal Flespi', 'number', 'min="1" max="2147483647"'],
  ['host', 'Host', 'text', 'maxlength="253"'],
  ['port', 'Porta TCP', 'number', 'min="1" max="65535"']
];

export function mountTrackerAdmin(root, client) {
  const section = document.createElement('section');
  section.className = 'panel tracker-admin';
  section.innerHTML = `<header class="panel-heading"><div><h2>Equipamentos físicos</h2>
    <p id="api-state" role="status">Consultando integração administrativa…</p></div></header>
    <details class="tracker-enrollment"><summary>Cadastrar equipamento</summary>
    <form class="tracker-form">${fields.map(([id, label, type, attrs]) =>
      '<label>' + label + '<input required name="' + id + '" type="' + type + '" ' + attrs + '></label>').join('')}
      <button class="button primary">Cadastrar equipamento</button><p role="status"></p>
    </form></details>
    <div class="tracker-list-header"><label class="search">Buscar<input type="search" placeholder="IMEI, modelo ou veículo"></label>
    <button type="button" class="button" data-reload>Atualizar equipamentos</button></div>
    <p role="status" data-load-status>Carregando equipamentos…</p>
    <div class="tracker-cards"></div>`;
  root.append(section);
  const cards = section.querySelector('.tracker-cards');
  const form = section.querySelector('form');
  const search = section.querySelector('input[type=search]');
  const notice = section.querySelector('[data-load-status]');
  const apiStatus = section.querySelector('#api-state');
  let vehicles = [];
  let customers = new Map();
  let assignments = new Map();
  let communications = new Map();
  let closed = false;
  let apiState = null;
  let loading = false;
  let pending = false;

  function applyFilter() {
    const query = search.value.trim().toLocaleLowerCase('pt-BR');
    let count = 0;
    for (const card of cards.children) {
      card.hidden = !card.dataset.search.includes(query);
      if (!card.hidden) count++;
    }
    notice.textContent = count || loading ? '' : 'Nenhum equipamento encontrado.';
  }

  function updateCommunication(card, equipment) {
    const communication = communications.get(equipment.id);
    const status = !communication || communication.fix_valid === false
      ? operationalStatus(communication, null)
      : 'online';
    const stale = communication &&
      Date.now() - Date.parse(communication.last_received_at) > 15 * 60_000;
    card.querySelector('[data-signal]').textContent = statusLabels[stale ? 'offline' : status];
    card.querySelector('[data-last]').textContent = displayDate(communication?.last_received_at);
    card.querySelector('[data-fix]').textContent = communication?.fix_valid === true ? 'GPS válido recebido'
      : communication?.fix_valid === false ? 'Último GPS inválido' : 'Aguardando posição GPS';
  }

  async function checkApi(id) {
    const path = id ? 'flespi-admin?integration_id=' + encodeURIComponent(id) : 'flespi-admin';
    const { data, error } = await client.functions.invoke(path, { method: 'POST', body: {} });
    if (error || !Object.hasOwn(checks, data?.state)) throw new Error('API Flespi indisponível');
    return data.state;
  }

  function equipmentCard(equipment) {
    const card = document.createElement('article');
    card.className = 'tracker-card';
    card.dataset.id = equipment.id;
    const assigned = assignments.get(equipment.id)?.tracker_id;
    const vehicle = vehicles.find(row => row.id === assigned);
    card.dataset.search = [equipment.imei, equipment.model, equipment.flespi_device_id, vehicle?.label, vehicle?.plate]
      .join(' ').toLocaleLowerCase('pt-BR');
    card.innerHTML = `<header><div><h3></h3><p data-binding></p></div><span class="pill" data-signal></span></header>
      <dl class="tracker-fields"></dl><div class="tracker-copy"><button type="button" class="button" data-copy="host">Copiar host</button>
      <button type="button" class="button" data-copy="port">Copiar porta</button></div>
      <form class="tracker-form"><label>Cliente<select name="customer"></select></label><label>Veículo<select name="vehicle"></select></label>
      <button class="button primary">Aprovar vínculo</button><button class="button" type="button" data-unlink>Desvincular</button></form>
      <div class="tracker-copy"><button type="button" class="button" data-check>Verificar no Flespi</button>
      <span data-api></span></div><p data-notice role="status"></p>`;
    card.querySelector('h3').textContent = equipment.model;
    card.querySelector('[data-binding]').textContent = vehicle ? 'Vínculo aprovado · ' + vehicle.label : 'Aguardando vinculação';
    const info = card.querySelector('dl');
    for (const [name, value, data] of [
      ['IMEI', equipment.imei], ['Fabricante', equipment.manufacturer], ['Gateway', 'Flespi'],
      ['Protocolo', equipment.protocol], ['Dispositivo', equipment.flespi_device_id], ['Canal', equipment.channel_id],
      ['Host', equipment.host], ['Porta TCP', equipment.port], ['Última comunicação', '', 'last'], ['Diagnóstico GPS', '', 'fix']
    ]) {
      const pair = document.createElement('div');
      const label = document.createElement('dt');
      const answer = document.createElement('dd');
      label.textContent = name;
      answer.textContent = value;
      if (data) answer.dataset[data] = '';
      pair.append(label, answer);
      info.append(pair);
    }
    updateCommunication(card, equipment);
    const binding = card.querySelector('form');
    const customer = binding.elements.customer;
    const target = binding.elements.vehicle;
    const submit = binding.querySelector('[type=submit], button.primary');
    const unlink = binding.querySelector('[data-unlink]');
    const note = card.querySelector('[data-notice]');
    const check = card.querySelector('[data-check]');
    customer.append(new Option('Selecione um cliente', ''));
    for (const [id, label] of customers) customer.append(new Option(label, id));
    customer.value = vehicle?.owner || '';

    function setVehicles(selected) {
      target.replaceChildren(new Option('Selecione um veículo', ''));
      for (const row of vehicles.filter(row => row.owner === customer.value)) {
        target.append(new Option([row.label, row.plate].filter(Boolean).join(' · '), row.id));
      }
      target.value = selected || '';
      target.disabled = !customer.value;
      submit.disabled = !target.value || target.value === assigned;
    }
    customer.onchange = () => setVehicles('');
    target.onchange = () => { submit.disabled = !target.value || target.value === assigned; };
    setVehicles(assigned);
    unlink.hidden = !vehicle;

    async function save(trackerId) {
      const current = card.dataset.id;
      submit.disabled = unlink.disabled = true;
      try {
        const { error } = await client.rpc('set_tracker_assignment', { equipment_id: current, vehicle_id: trackerId });
        if (error) throw error;
        await load();
        const updated = Array.from(cards.children).find(node => node.dataset.id === current);
        if (updated) updated.querySelector('[data-notice]').textContent = trackerId ? 'Vínculo aprovado.' : 'Equipamento desvinculado.';
      } catch (error) {
        note.textContent = error.code === '23505'
          ? 'O veículo já tem um equipamento vinculado.'
          : 'Não foi possível alterar o vínculo.';
      } finally {
        submit.disabled = !target.value || target.value === assigned;
        unlink.disabled = false;
      }
    }

    binding.onsubmit = event => {
      event.preventDefault();
      if (target.value && !submit.disabled) void save(target.value);
    };
    unlink.onclick = () => { void save(null); };
    card.querySelectorAll('[data-copy]').forEach(button => {
      button.onclick = async () => {
        try {
          await navigator.clipboard.writeText(String(equipment[button.dataset.copy]));
          note.textContent = button.dataset.copy === 'host' ? 'Host copiado.' : 'Porta copiada.';
        } catch {
          note.textContent = 'Não foi possível acessar a área de transferência.';
        }
      };
    });
    check.disabled = apiState !== 'configured';
    check.onclick = async () => {
      check.disabled = true;
      try {
        card.querySelector('[data-api]').textContent = checks[await checkApi(equipment.id)];
      } catch {
        card.querySelector('[data-api]').textContent = 'Falha na consulta ao Flespi.';
      } finally {
        check.disabled = false;
      }
    };
    return card;
  }

  async function load() {
    if (closed) return;
    if (loading) {
      pending = true;
      return;
    }
    loading = true;
    try {
      const [equipment, binding, signals, inventory, customerRows] = await Promise.all([
        listFleetTable(client, 'tracker_integrations', '*', 'id'),
        listFleetTable(client, 'tracker_assignments', 'integration_id,tracker_id', 'integration_id'),
        listFleetTable(client, 'tracker_communications', '*', 'integration_id'),
        listFleetTable(client, 'trackers', 'id,label,plate,owner', 'id'),
        client.rpc('viatrack_tracker_customers').then(rowsOf)
      ]);
      if (closed) return;
      vehicles = inventory;
      customers = new Map(customerRows.map(row => [row.id, row.label]));
      assignments = new Map(binding.map(row => [row.integration_id, row]));
      communications = new Map(signals.map(row => [row.integration_id, row]));
      cards.replaceChildren(...equipment.map(equipmentCard));
      loading = false;
      applyFilter();
    } catch {
      notice.textContent = 'Não foi possível carregar a central de equipamentos.';
    } finally {
      loading = false;
      if (pending) {
        pending = false;
        void load();
      }
    }
  }

  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('button');
    const status = form.querySelector('[role=status]');
    submit.disabled = true;
    try {
      const payload = Object.fromEntries(new FormData(form));
      for (const [key, value] of Object.entries(payload)) payload[key] = value.trim();
      for (const key of ['flespi_device_id', 'channel_id', 'port']) payload[key] = Number(payload[key]);
      payload.protocol = payload.protocol.toLowerCase();
      const { error } = await client.from('tracker_integrations').insert(payload);
      if (error) throw error;
      form.reset();
      status.textContent = 'Equipamento cadastrado. Aguardando vinculação.';
      await load();
    } catch (error) {
      status.textContent = error.code === '23505' ? 'IMEI ou ID Flespi já cadastrado.' : 'Não foi possível salvar. Confira os campos.';
    } finally {
      submit.disabled = false;
    }
  };
  search.oninput = applyFilter;
  section.querySelector('[data-reload]').onclick = () => { void load(); };
  void load();
  void checkApi().then(state => {
    if (closed) return;
    apiState = state;
    apiStatus.textContent = checks[state];
    cards.querySelectorAll('[data-check]').forEach(button => { button.disabled = state !== 'configured'; });
  }).catch(() => { apiStatus.textContent = 'Integração administrativa indisponível.'; });

  let frame;
  const channel = client.channel('equipment-diagnostics-' + crypto.randomUUID());
  const refreshSignal = ({ new: row }) => {
    if (closed || !row.integration_id) return;
    communications.set(row.integration_id, row);
    const card = Array.from(cards.children).find(node => node.dataset.id === row.integration_id);
    if (card) updateCommunication(card, { id: row.integration_id });
  };
  for (const event of ['INSERT', 'UPDATE']) {
    channel.on('postgres_changes', { event, schema: 'public', table: 'tracker_communications' }, refreshSignal);
  }
  channel.subscribe();
  frame = setInterval(() => {
    for (const card of cards.children) updateCommunication(card, { id: card.dataset.id });
  }, 30_000);
  return () => {
    closed = true;
    clearInterval(frame);
    void client.removeChannel(channel);
  };
}
