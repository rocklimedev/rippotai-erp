import { ALL_FLOORS, UNASSIGNED_FLOOR, plannerLocationOptions } from './plannerModel';

export default function PlannerFloorSelect({
  floors,
  value,
  onChange,
  label = 'Area / Floor',
  filterMode = false,
  disabled,
  form,
}) {
  const groups = plannerLocationOptions(floors);
  const visible = floors.some(({ id }) => id === value) ||
    (filterMode && [ALL_FLOORS, UNASSIGNED_FLOOR].includes(value));
  return (
    <select
      aria-label={label}
      className="inos-select"
      form={form}
      value={visible ? value : filterMode ? ALL_FLOORS : ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {filterMode ? (
        <option value={ALL_FLOORS}>Combined Area (All Areas / Floors)</option>
      ) : (
        <option value="">Unassigned</option>
      )}
      {groups.filter(({ options }) => options.length > 0).map(({ label, options }) => (
        <optgroup key={label} label={label}>
          {options.map(({ id, label: name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </optgroup>
      ))}
      {filterMode && <option value={UNASSIGNED_FLOOR}>Unassigned</option>}
    </select>
  );
}
