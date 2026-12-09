// Lower-cases and crudely singularises so "Eggs" matches "Egg" (same rule as the frontend).
exports.normalizeName = (name) => {
  const s = String(name).trim().toLowerCase().replace(/\s+/g, ' ');
  return s.length > 3 && s.endsWith('s') && !s.endsWith('ss') ? s.slice(0, -1) : s;
};
