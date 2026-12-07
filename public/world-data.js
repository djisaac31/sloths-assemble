export const guestKey = 'sloths-assemble-worlds-v1';
export const slothsPerWorld = 10;
export const varieties = [
  ['Brown-throated', '#98633d'], ['Golden', '#d99938'],
  ['Mossback', '#668046'], ['Silver', '#888d95'], ['Moonlight', '#7465a7']
];

export async function api(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The server is unavailable.');
  return data;
}

export async function loadWorlds() {
  const { user } = await api('/api/me');
  const worlds = user ? (await api('/api/worlds')).worlds : JSON.parse(localStorage.getItem(guestKey) || '[]');
  return { user, worlds };
}

export function countDefeats(world) {
  const ids = [...new Set(world.tamed)].filter(id => Number.isInteger(id) && id >= 0 && id < slothsPerWorld);
  const counts = varieties.map(() => 0);
  for (const id of ids) counts[id % varieties.length]++;
  return { counts, total: ids.length };
}
