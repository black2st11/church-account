export function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().startsWith(value);
}

export function weekNumber(date) {
  const start = new Date(date.slice(0, 4) + "-01-01");
  const firstMonday = +start + ((8 - start.getUTCDay()) % 7) * 86400000;
  const days = (+new Date(date) - firstMonday) / 86400000;
  return days < -1 ? 0 : 1 + Math.max(0, Math.floor(days / 7));
}
