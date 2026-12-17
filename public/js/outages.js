// Which reported outages belong to which plant. Shared by the server and the browser.
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/karnkraftverk|kraftverket|kraftverk|kraftstation|kraftvarmeverk|vindkraftspark|vindkraftpark|vindpark|vind\b|block ?\d+/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim().split(' ')[0].replace(/s$/, '');

/** Matches an outage to a plant on the map by its leading place name and zone. */
export function outagesFor(plant, outages) {
  const key = norm(plant.name);
  return key.length < 4 ? [] : outages.filter((o) => o.zone === plant.zone && norm(o.plant) === key);
}
