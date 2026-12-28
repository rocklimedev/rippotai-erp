export function statusLabel(status) {
  const value = String(status ?? '');
  const label = value.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!label) return '—';
  if (label.toLowerCase() === 'for construction') return 'On Site';
  const words = value.includes('_') || label === label.toUpperCase() ? label.toLowerCase() : label;
  return words.replace(/\b\w/g, (letter) => letter.toUpperCase());
}
