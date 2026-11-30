import type { SiteRecceRoom } from '../models/site-recce-room.model';

export function num(value: unknown, digits: number) {
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString('en-IN', { maximumFractionDigits: digits })
    : '';
}

const feetPerUnit = { FT: 1, IN: 1 / 12, M: 1 / 0.3048, CM: 1 / 30.48 };

function feetInches(feet: number | null) {
  if (feet === null || !Number.isFinite(feet)) return '';
  const hundredths = Math.round(feet * 1200);
  const wholeFeet = Math.floor(hundredths / 1200);
  const inches = (hundredths - wholeFeet * 1200) / 100;
  return `${wholeFeet}'-${inches}"`;
}

export function roomMeasurements(room: SiteRecceRoom) {
  const factor = feetPerUnit[room.measurement_unit] ?? 1;
  const toFeet = (value: number | null) =>
    String(value ?? '').trim() ? Number(value) * factor : null;
  const length = toFeet(room.length);
  const width = toFeet(room.width);
  const storedArea = String(room.area ?? '').trim()
    ? Number(room.area) * factor ** 2
    : null;
  // Derived area uses the same rounded measurements shown on the sheet.
  const area =
    storedArea ??
    (length !== null && width !== null && length >= 0 && width >= 0
      ? (Math.round(length * 1200) * Math.round(width * 1200)) / 1200 ** 2
      : NaN);

  return {
    length: feetInches(length),
    width: feetInches(width),
    height: feetInches(toFeet(room.height)),
    area: Number.isFinite(area) ? Number(area.toFixed(2)) : '',
  };
}
