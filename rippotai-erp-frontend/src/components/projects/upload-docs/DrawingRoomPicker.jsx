import { useGetSiteRecceByProjectQuery } from '@/api/documents/site-recce.api';
import { useGetProjectSpacesQuery } from '@/api/documents/scope-of-work.api';
import { Field, SelectInput } from '@/components/inos';

export default function DrawingRoomPicker({ projectId, value = '', onChange, disabled, mixed }) {
  const {
    currentData: recce,
    isFetching: recceLoading,
    isError: recceError,
  } = useGetSiteRecceByProjectQuery(projectId, {
    skip: !projectId,
    refetchOnMountOrArgChange: true,
  });
  const {
    currentData: spaces,
    isFetching: spacesLoading,
    isError: spacesError,
  } = useGetProjectSpacesQuery(projectId, { skip: !projectId, refetchOnMountOrArgChange: true });

  const rooms = new Map();
  for (const rawName of [
    ...(spaces || []).map((space) => space.name),
    ...(recce?.rooms || []).map((room) => room.room_name),
  ]) {
    const name = rawName?.trim();
    if (name && !rooms.has(name.toLowerCase())) rooms.set(name.toLowerCase(), name);
  }
  const names = [...rooms.values()];
  const loading = recceLoading || spacesLoading;
  const hint = !projectId
    ? 'Choose a project to see its rooms.'
    : loading
      ? 'Loading project rooms…'
      : recceError || spacesError
        ? 'Some project rooms could not be loaded.'
        : !names.length
          ? 'No rooms saved in Site Recce or Scope of Work.'
          : undefined;

  return (
    <Field label="Room" optional hint={hint}>
      <SelectInput
        aria-label="Room"
        value={mixed ? '__mixed__' : value}
        disabled={disabled || !projectId || loading}
        onChange={(event) => onChange(event.target.value)}
      >
        {mixed && (
          <option value="__mixed__" disabled>
            Mixed rooms
          </option>
        )}
        <option value="">No specific room</option>
        {value && !names.includes(value) && <option value={value}>{value}</option>}
        {names.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </SelectInput>
    </Field>
  );
}
