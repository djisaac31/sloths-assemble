import * as catalogue from './world-data.mjs';
import * as garden from './garden-data.mjs';
import * as maps from './biome-map.mjs';
import * as goals from './biome-goals.mjs';
import * as skills from './skill-tree.mjs';
import * as powers from './fruit-powers.mjs';
import * as blades from './swords.mjs';
import * as story from './campaign.mjs';
import * as kit from './campaign-kit.mjs';
import { validWorld } from './save-validation.mjs';

const format = 'sloths-assemble-worlds';

export function exportWorlds(worlds) {
  const blob = new Blob([JSON.stringify({ format, version: 1, worlds }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sloths-assemble-saves.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readWorldBackup(file) {
  if (file.size > 2_000_000) throw new Error('The save file is too large.');
  const backup = JSON.parse(await file.text());
  if (backup?.format !== format || backup.version !== 1 || !Array.isArray(backup.worlds) ||
      backup.worlds.length < 1 || backup.worlds.length > 12 ||
      !backup.worlds.every(world => validWorld(world, catalogue, garden, maps, goals, skills, powers, blades, story, kit)) ||
      new Set(backup.worlds.map(world => world.id)).size !== backup.worlds.length) {
    throw new Error('Choose a valid Sloths Assemble save backup.');
  }
  return backup.worlds;
}
