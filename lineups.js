function resolveLineup(groups, worlds, limit, catalogue) {
  if (!Array.isArray(groups) || !groups.length || groups.length > limit ||
      groups.some(group => !Array.isArray(group) || !group.length || group.length > 10)) return null;
  const seen = new Set();
  const lineup = [];
  for (const group of groups) {
    const members = [];
    for (const pick of group) {
      if (!pick || typeof pick.world !== 'string' || !catalogue.validSlothId(pick.id)) return null;
      const key = pick.world + ':' + pick.id;
      const world = worlds.find(item => item.id === pick.world);
      if (!world || !catalogue.ownsSloth(world, pick.id) || seen.has(key)) return null;
      seen.add(key);
      members.push({ ...catalogue.slothStats(world, pick.id), pick: { world: pick.world, id: pick.id } });
    }
    if (!catalogue.intactSquads(worlds, group)) return null;
    lineup.push(members);
  }
  return lineup;
}

module.exports = { resolveLineup };
