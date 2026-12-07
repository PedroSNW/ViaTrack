let map,layer,container;
export function releaseMap(){if(map)map.remove();map=null;container=null}
export function fleetMap(element,rows,selected,icon,select,focus=false){
 if(container!==element){
   releaseMap();container=element;
   // The dashboard can remove the map while Leaflet still has a zoom timer pending.
   map=L.map(element,{scrollWheelZoom:false,zoomControl:true,zoomAnimation:false}).setView([-19.924,-43.966],11);
   const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
   const warning=document.createElement('span');warning.className='tile-warning';warning.hidden=true;warning.textContent='Cartografia indisponível. Confira a lista de veículos.';element.append(warning);
   tiles.on('tileerror',()=>warning.hidden=false);
   layer=L.layerGroup().addTo(map);
 }
 layer.clearLayers();
 const bounds=[];
 rows.forEach(v=>{
   const pos=[v.position.lat,v.position.lng];
   bounds.push(pos);
   const marker=L.marker(pos,{title:v.name,alt:v.name,icon:L.divIcon({className:'geo-pin '+v.status,html:icon('car'),iconSize:[31,31]})}).addTo(layer);
   marker.on('click',()=>select(v.id));
   if(v.id===selected){marker.bindTooltip(v.name,{permanent:true,direction:'top'}).openTooltip();if(focus)map.setView(pos,14)}
 });
 if(!element.dataset.initialized&&bounds.length){map.fitBounds(bounds,{padding:[32,32],maxZoom:13});element.dataset.initialized='yes'}
}
