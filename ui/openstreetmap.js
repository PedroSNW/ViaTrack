let map, container, resize, route, motion;
const markers = new Map();
const reducedMotion = () => document.documentElement.dataset.motion === 'true' ||
  matchMedia('(prefers-reduced-motion: reduce)').matches;

export function releaseMap() {
  resize?.disconnect();
  window.viatrackPreferences?.motion.removeEventListener('change', motion);
  for (const entry of markers.values()) cancelAnimationFrame(entry.animation);
  markers.clear();
  map?.remove();
  map = container = route = null;
}

function updatePosition(entry, target) {
  if (entry.target?.equals(target)) return;
  const origin = entry.marker.getLatLng();
  entry.target = target;
  cancelAnimationFrame(entry.animation);
  if (reducedMotion() || origin.distanceTo(target) > 3000) {
    entry.marker.setLatLng(target);
    return;
  }
  const start = performance.now();
  function step(now) {
    const progress = Math.min(1, (now - start) / 420);
    const eased = 1 - (1 - progress) ** 3;
    entry.marker.setLatLng([
      origin.lat + (target.lat - origin.lat) * eased, origin.lng + (target.lng - origin.lng) * eased
    ]);
    if (progress < 1) entry.animation = requestAnimationFrame(step);
  }
  entry.animation = requestAnimationFrame(step);
}

export function fleetMap(element, rows, selected, icon, select, focus = false, path = []) {
  if (container !== element) {
    releaseMap();
    container = element;
    map = L.map(element, { scrollWheelZoom: false, zoomControl: true, zoomAnimation: false })
      .setView([-14.2, -51.9], 4);
    resize = new ResizeObserver(() => map?.invalidateSize({ pan: false }));
    resize.observe(element);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    const warning = document.createElement('span');
    warning.className = 'tile-warning';
    warning.hidden = true;
    warning.textContent = 'Cartografia indisponível. Confira a lista de veículos.';
    element.append(warning);
    tiles.on('tileerror', () => { warning.hidden = false; });
    route = L.polyline([], { color: '#6151bf', weight: 4, dashArray: '6 7' }).addTo(map);
    motion = () => {
      if (!reducedMotion()) return;
      for (const entry of markers.values()) {
        cancelAnimationFrame(entry.animation);
        entry.marker.setLatLng(entry.target);
      }
    };
    window.viatrackPreferences?.motion.addEventListener('change', motion);
  }

  const located = rows.filter(vehicle => vehicle.position);
  const ids = new Set(located.map(vehicle => vehicle.id));
  for (const [id, entry] of markers) {
    if (ids.has(id)) continue;
    cancelAnimationFrame(entry.animation);
    entry.marker.remove();
    markers.delete(id);
  }
  const bounds = [];
  for (const vehicle of located) {
    const target = L.latLng(vehicle.position.lat, vehicle.position.lng);
    const heading = vehicle.positionRecord?.direction_deg;
    const pinState = ['moving', 'stopped'].includes(vehicle.status) ? vehicle.status : 'offline';
    const active = vehicle.id === selected;
    const style = [pinState, heading, active].join('/');
    const pin = () => L.divIcon({
      className: 'geo-pin ' + pinState + (active ? ' active' : ''),
      html: heading == null ? icon(pinState) : '<span class="geo-heading" style="transform:rotate(' + heading + 'deg)">▲</span>',
      iconSize: [31, 31]
    });
    bounds.push(target);
    let entry = markers.get(vehicle.id);
    if (!entry) {
      const marker = L.marker(target, { icon: pin(), zIndexOffset: active ? 200 : 0 }).addTo(map);
      const label = document.createElement('span');
      marker.bindTooltip(label, { permanent: true, direction: 'top' }).openTooltip();
      marker.on('click', () => select(vehicle.id));
      entry = { marker, label, target, style };
      markers.set(vehicle.id, entry);
    } else {
      if (entry.style !== style) {
        entry.marker.setIcon(pin()).setZIndexOffset(active ? 200 : 0);
        entry.style = style;
      }
      updatePosition(entry, target);
    }
    entry.label.textContent = vehicle.name;
    entry.marker.getElement()?.setAttribute('aria-label', vehicle.name + ' · ' + vehicle.statusLabel);
    entry.marker.getTooltip().getElement()?.classList.toggle('optional-map-label', !active);
    if (active && focus) map.setView(target, Math.max(map.getZoom(), 14), { animate: false });
  }
  route.setLatLngs(path);
  if (!element.dataset.initialized && bounds.length) {
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 13 });
    element.dataset.initialized = 'yes';
  }
}
