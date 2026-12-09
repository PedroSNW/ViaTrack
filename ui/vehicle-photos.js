import { getSupabase } from './auth.js';

const maximumBytes = 5 * 1024 * 1024;
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];

export async function loadRegisteredVehicles(grid, status, onLoad) {
  const client = getSupabase();
  try {
    const [{ data, error }, { data: sessionData }] = await Promise.all([
      client.from('trackers').select('id,label,plate,owner').order('created_at', { ascending: false }),
      client.auth.getSession()
    ]);
    if (!grid.isConnected) return;
    if (error) throw error;
    const bucket = client.storage.from('viatrack-vehicle-photos');
    grid.prepend(...data.map(tracker =>
      createVehicleCard(tracker, bucket, tracker.owner === sessionData.session?.user.id)
    ));
    status.textContent = '';
    onLoad();
  } catch {
    status.textContent = 'Alguns veículos não puderam ser carregados.';
  }
}

function createVehicleCard(tracker, bucket, canUpload) {
  const path = tracker.id + '/vehicle.png';
  const card = document.createElement('article');
  card.className = 'vehicle-photo-card fleet-vehicle-card';
  card.dataset.vehicleId = tracker.id;
  card.dataset.vehicleSearch = [tracker.label, tracker.plate].filter(Boolean).join(' ');
  card.innerHTML = `<div class="vehicle-photo-frame"><span>Sem foto</span><img loading="lazy" hidden></div>
    <div class="vehicle-photo-details"><h3></h3><p class="vehicle-photo-plate"></p>
    <p class="demo-vehicle-status">Consultando telemetria…</p>
    <button type="button" class="button" data-locate="${tracker.id}" hidden>Localizar no mapa</button>
    <label class="button vehicle-photo-upload"><span>Adicionar foto PNG</span>
    <input type="file" accept="image/png,.png" class="visually-hidden"></label>
    <p class="vehicle-photo-status" role="status"></p></div>`;
  card.querySelector('h3').textContent = tracker.label;
  card.querySelector('.vehicle-photo-plate').textContent = tracker.plate || 'Placa não informada';
  const image = card.querySelector('img');
  image.alt = 'Foto de ' + tracker.label;
  const placeholder = card.querySelector('.vehicle-photo-frame span');
  const input = card.querySelector('input');
  const caption = card.querySelector('label span');
  const notice = card.querySelector('[role=status]');
  card.querySelector('.vehicle-photo-upload').hidden = !canUpload;

  image.onload = () => {
    image.hidden = false;
    placeholder.hidden = true;
    caption.textContent = 'Substituir foto PNG';
  };
  image.onerror = () => {
    image.hidden = true;
    placeholder.hidden = false;
    caption.textContent = 'Adicionar foto PNG';
  };

  async function loadPhoto() {
    const { data, error } = await bucket.createSignedUrl(path, 300);
    if (error || !data?.signedUrl) return false;
    image.src = data.signedUrl;
    return true;
  }

  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.disabled = true;
    notice.textContent = 'Enviando foto…';
    try {
      const bytes = new Uint8Array(await file.slice(0, pngSignature.length).arrayBuffer());
      if (file.size > maximumBytes || !pngSignature.every((byte, index) => byte === bytes[index])) {
        notice.textContent = 'Escolha um arquivo PNG de até 5 MB.';
        return;
      }
      const { error } = await bucket.upload(path, file, {
        contentType: 'image/png', cacheControl: '0', upsert: true
      });
      if (error) throw error;
      const refreshed = await loadPhoto();
      notice.textContent = refreshed ? 'Foto salva.' : 'Foto salva. Reabra a página para visualizar.';
    } catch {
      notice.textContent = 'Não foi possível enviar a foto. Tente novamente.';
    } finally {
      input.value = '';
      input.disabled = false;
    }
  };

  void loadPhoto().catch(() => {});
  return card;
}
