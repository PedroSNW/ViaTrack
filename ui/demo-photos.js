const credits = {
  'vt-01': ['Fiat_Fiorino.JPG', 'Thomas doerfer', '3.0'],
  'vt-02': ['VW_Saveiro_1.6_doble_cabina_2020_front.jpg', 'Maxi-carp-99', '4.0'],
  'vt-03': ['2012_Fiat_Strada_1.4_Working.jpg', 'RL GNZLZ', '2.0'],
  'vt-04': ['Renault_Master_Van_in_Munich.jpg', 'Ominae', '4.0'],
  'vt-05': ['2023_Chevrolet_Montana_LTZ_front.jpg', 'Maxi-Napo-99', '4.0'],
  'vt-06': ['2020_Iveco_Daily_Hi-Matic_2.3_Front.jpg', 'Vauxford', '4.0']
};

export function demoVehicleCard(vehicle, status, date) {
  const [file, photographer, license] = credits[vehicle.id];
  const source = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file);
  const licenseUrl = 'https://creativecommons.org/licenses/by-sa/' + license + '/';
  const speed = vehicle.speed === null ? '—' : vehicle.speed + ' km/h';

  return `<article class="vehicle-photo-card fleet-vehicle-card">
    <div class="vehicle-photo-frame">
      <img src="/demo-photos/${vehicle.id}.png" alt="Foto de um ${vehicle.name}" loading="lazy" decoding="async">
    </div>
    <div class="vehicle-photo-details">
      <h3>${vehicle.name}</h3>
      <p class="vehicle-photo-plate">${vehicle.plate} · ${vehicle.area}</p>
      <div class="demo-vehicle-status">${status}<span>${speed}</span></div>
      <p class="demo-vehicle-signal">Último sinal · ${date}</p>
      <button class="text-button" data-locate="${vehicle.id}" aria-label="Localizar ${vehicle.name} no mapa">Localizar no mapa</button>
      <p class="demo-photo-credit"><a href="${source}" target="_blank" rel="noopener noreferrer">Foto de ${photographer}</a> · <a href="${licenseUrl}" target="_blank" rel="noopener noreferrer">CC BY-SA ${license}</a> · Redimensionada</p>
    </div>
  </article>`;
}
