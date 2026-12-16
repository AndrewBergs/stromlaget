// Street-level map from OpenStreetMap, by way of OpenFreeMap (OpenMapTiles schema).
// Nothing is requested until the visitor zooms past FROM.
export const FROM = 6.5;
export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const TILES = 'https://tiles.openfreemap.org/planet';

const LAND = '#15292d', WATER = '#0a1a1f', INK = '#dfe9e3', SOFT = '#a9bcb8';
const grow = (...stops) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops];
// Forest and fields wait until the price colours have faded, so the two never mix.
const SETTLE = ['interpolate', ['linear'], ['zoom'], 8, 0, 9.5, 1];
const cls = (...names) => ['match', ['get', 'class'], names, true, false];
const name = ['coalesce', ['get', 'name'], ['get', 'name:latin']];
const text = (size, font = 'Noto Sans Regular') => ({ 'text-field': name, 'text-font': [font], 'text-size': size, 'text-max-width': 8 });
const halo = (color = INK) => ({ 'text-color': color, 'text-halo-color': WATER, 'text-halo-width': 1.4 });

const layer = (id, type, sourceLayer, rest) => ({ id: `osm-${id}`, type, source: 'osm', 'source-layer': sourceLayer, minzoom: FROM, ...rest });
const road = (id, filter, color, width, minzoom = FROM) => layer(id, 'line', 'transportation', { minzoom, filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width } });

const BASE = [
  layer('wood', 'fill', 'landcover', { filter: cls('wood'), paint: { 'fill-color': '#16342e', 'fill-opacity': SETTLE } }),
  layer('open', 'fill', 'landcover', { filter: cls('grass', 'farmland'), paint: { 'fill-color': '#1c3431', 'fill-opacity': SETTLE } }),
  layer('town', 'fill', 'landuse', { filter: cls('residential', 'commercial', 'industrial', 'retail'), paint: { 'fill-color': '#1e363c' } }),
  layer('water', 'fill', 'water', { paint: { 'fill-color': WATER } }),
  layer('stream', 'line', 'waterway', { minzoom: 9, paint: { 'line-color': WATER, 'line-width': grow(9, 0.6, 18, 10) } }),
  layer('runway', 'line', 'aeroway', { minzoom: 11, paint: { 'line-color': '#2d484e', 'line-width': grow(11, 1, 17, 30) } }),
  road('path', cls('path', 'track'), '#2f4b50', grow(13, 0.5, 19, 4), 13.5),
  road('street', cls('minor', 'service'), '#35535a', grow(11, 0.4, 14, 2, 19, 22), 11.5),
  road('road', cls('secondary', 'tertiary'), '#3f6067', grow(8, 0.4, 14, 4, 19, 30), 8.5),
  road('main', cls('motorway', 'trunk', 'primary'), '#547a80', grow(6, 0.4, 10, 1.6, 14, 6, 19, 38)),
  layer('rail', 'line', 'transportation', { minzoom: 9, filter: cls('rail', 'transit'), paint: { 'line-color': '#6d8a8a', 'line-width': grow(9, 0.5, 18, 3), 'line-dasharray': [4, 2] } }),
  layer('building', 'fill', 'building', { minzoom: 13, paint: { 'fill-color': '#3b5759', 'fill-outline-color': '#6d8c8b' } }),
];

const NAMES = [
  layer('street-name', 'symbol', 'transportation_name', { minzoom: 13.5, filter: cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'), layout: { ...text(['interpolate', ['linear'], ['zoom'], 13, 10, 19, 15]), 'symbol-placement': 'line' }, paint: halo(SOFT) }),
  layer('number', 'symbol', 'housenumber', { minzoom: 16.5, layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: halo() }),
  layer('water-name', 'symbol', 'water_name', { minzoom: 11, layout: text(12, 'Noto Sans Italic'), paint: halo('#8fb3c4') }),
  layer('village', 'symbol', 'place', { minzoom: 10, filter: cls('village', 'hamlet', 'suburb', 'quarter', 'neighbourhood', 'island', 'isolated_dwelling'), layout: text(['interpolate', ['linear'], ['zoom'], 10, 11, 16, 15]), paint: halo(SOFT) }),
  layer('town-name', 'symbol', 'place', { filter: cls('city', 'town'), layout: { ...text(['match', ['get', 'class'], 'city', 16, 13], 'Noto Sans Bold'), 'symbol-sort-key': ['get', 'rank'] }, paint: halo() }),
];

/**
 * Adds the street map under the power lines and its names under the plants. The drawn
 * country map stays in place until the tiles are there, and for good if they never arrive.
 */
export function addDetail(map, { below, belowNames }) {
  map.addSource('osm', { type: 'vector', url: TILES });
  for (const l of BASE) map.addLayer(l, below);
  for (const l of NAMES) map.addLayer(l, belowNames);
  const ready = (e) => {
    if (e.sourceId !== 'osm' || !e.tile) return;
    map.off('sourcedata', ready);
    // Beyond here the street map's own shoreline takes over from the simplified one.
    map.setPaintProperty('sea', 'background-color', ['interpolate', ['linear'], ['zoom'], 7, WATER, 8, LAND]);
    map.setPaintProperty('zones', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 7, 1, 9, 0]);
    map.setLayerZoomRange('land', 0, 8);
    map.setLayerZoomRange('lakes', 0, 7.5);
  };
  map.on('sourcedata', ready);
}
