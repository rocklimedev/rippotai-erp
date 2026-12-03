import { SelectInput } from '@/components/inos';

export default function DrawingAreaFilter({ names, value, onChange }) {
  const areas = [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return (
    <SelectInput aria-label="Area Name filter" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">All areas</option>
      <option value="__unassigned__">Unassigned</option>
      {areas.map((name) => <option key={name} value={name}>{name}</option>)}
    </SelectInput>
  );
}
