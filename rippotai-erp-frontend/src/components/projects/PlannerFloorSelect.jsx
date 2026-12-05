import { plannerLocationGroups } from './plannerModel';

export default function PlannerFloorSelect({
  floors,
  value,
  onChange,
  label = 'Area',
  emptyLabel = 'Unassigned',
  floorsOnly = false,
  disabled,
  form,
}) {
  const groups = plannerLocationGroups(floors);
  const visible =
    floors.some(({ id }) => id === value) &&
    (!floorsOnly || !groups.areas.some(({ id }) => id === value));
  return (
    <select
      aria-label={label}
      className="inos-select"
      form={form}
      value={visible ? value : ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{emptyLabel}</option>
      {!floorsOnly && groups.areas.length > 0 && (
        <optgroup label="Areas">
          {groups.areas.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </optgroup>
      )}
      {groups.floors.map((floor) => (
        <optgroup key={floor.id} label={floor.name}>
          <option value={floor.id}>{floor.name} (entire floor)</option>
          {floor.spaces.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </optgroup>
      ))}
      {groups.unplacedSpaces.length > 0 && (
        <optgroup label="Spaces without a floor">
          {groups.unplacedSpaces.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
