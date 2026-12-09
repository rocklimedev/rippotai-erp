// Lead temperature (Hot / Warm / Cold) and service (Design / Build) for the
// pipeline. Rippotai brand colours only: green #0D3D2F, gold #D9B061, grey #8C8C8C.

import { X } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { TEMPERATURES } from './dealMeta';

/** Solid temperature badge (Hot = brand green, Warm = gold, Cold = grey). */
export function TempBadge({ tag, size }) {
  if (!tag || !TEMPERATURES.some((t) => t.value === tag)) return null;
  return (
    <span
      className={`crm-temp crm-temp--${tag.toLowerCase()} ${size === 'lg' ? 'crm-temp--lg' : ''}`}
      data-testid="temp-badge"
      title={`${tag} lead`}
    >
      {tag}
    </span>
  );
}

/** Small DESIGN / BUILD label. */
export function ServiceLabel({ service }) {
  const v = service === 'BUILD' ? 'BUILD' : 'DESIGN';
  return (
    <span className={`crm-service crm-service--${v.toLowerCase()}`} data-testid="service-label">
      {v}
    </span>
  );
}

/**
 * Cards and list rows use an explicit menu. The deal drawer uses labeled controls.
 * Keep interactions within the control so they cannot open or drag the card.
 */
export function TempMarker({ tag, onChange, compact }) {
  const stop = (e) => e.stopPropagation();
  if (compact) {
    return (
      <span onPointerDown={stop} onMouseDown={stop} onClick={stop} onKeyDown={stop} data-testid="temp-marker">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="crm-tempmark crm-tempmark--compact" aria-label={`Change lead temperature${tag ? `, currently ${tag}` : ''}`}>
              {tag ? <TempBadge tag={tag} /> : 'Set temperature'}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {TEMPERATURES.map(({ label, value }) => (
              <DropdownMenuItem key={value} disabled={tag === value} onSelect={() => onChange(value)}>
                {label}{tag === value ? ' (current)' : ''}
              </DropdownMenuItem>
            ))}
            {tag && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => onChange(null)}>Clear temperature</DropdownMenuItem></>}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    );
  }
  return (
    <span
      className="crm-tempmark"
      role="radiogroup"
      aria-label="Lead temperature"
      onPointerDown={stop}
      onMouseDown={stop}
      onKeyDown={stop}
      onClick={stop}
      data-testid="temp-marker"
    >
      {TEMPERATURES.map((t) => (
        <button
          key={t.value}
          type="button"
          role="radio"
          aria-checked={tag === t.value}
          className={`crm-tempmark__btn crm-tempmark__btn--${t.value.toLowerCase()}`}
          title={tag === t.value ? `${t.label} (current)` : `Mark ${t.label}`}
          onClick={() => {
            if (tag !== t.value) onChange(t.value);
          }}
          data-temp={t.value}
        >
          {t.label}
        </button>
      ))}
      {tag && (
        <button
          type="button"
          className="crm-tempmark__clear"
          aria-label={`Clear ${tag} temperature`}
          title="Clear temperature"
          data-testid="temp-clear"
          onClick={() => onChange(null)}
        >
          <X aria-hidden size={11} />
        </button>
      )}
    </span>
  );
}
