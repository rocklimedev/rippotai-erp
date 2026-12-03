export default function PlannerFloorSelect({ floors, value, onChange, label = 'Area or space', disabled, form }) {
  return (
    <select
      aria-label={label}
      className="inos-select"
      form={form}
      value={floors.some(({ id }) => id === value) ? value : ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">Unassigned</option>
      {floors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select>
  );
}
