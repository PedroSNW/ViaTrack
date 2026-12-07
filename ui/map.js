import { fleetMap as streetMap, releaseMap } from './openstreetmap.js';

const locations = {
  'vt-01': [-19.852, -43.977],
  'vt-02': [-19.878, -43.927],
  'vt-03': [-19.919, -43.938],
  'vt-04': [-19.974, -44.020],
  'vt-05': [-19.968, -43.966],
  'vt-06': [-19.938, -43.936]
};

export { releaseMap };

export function fleetMap(element, rows, selected, icon, select, focus = false) {
  const vehicles = rows.flatMap(row => {
    const base = locations[row.id];
    if (!base) return [];
    return [{
      ...row,
      position: {
        lat: base[0] - (row.y - row.startY) * .11,
        lng: base[1] + (row.x - row.startX) * .11
      }
    }];
  });
  streetMap(element, vehicles, selected, icon, select, focus);
}
