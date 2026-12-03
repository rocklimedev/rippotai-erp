import { useGetDrawingAreasQuery } from '@/api/documents/drawing.api';
import { Field, SelectInput } from '@/components/inos';
import { projectFloors } from '../plannerModel';

export default function DrawingAreaPicker({ projectId, value, onChange, disabled }) {
  const { currentData, isFetching, isError } = useGetDrawingAreasQuery(projectId, {
    skip: !projectId,
    refetchOnMountOrArgChange: true,
  });
  const areas = projectFloors(currentData?.data ?? currentData ?? []);
  const hint = isError ? 'Could not load project areas.' :
    isFetching ? 'Loading project areas…' :
    projectId && !areas.length ? 'No areas or spaces are available for this project.' : undefined;

  return (
    <Field label="Area Name" optional hint={hint}>
      <SelectInput
        aria-label="Area Name"
        value={value ?? ''}
        disabled={disabled || !projectId || isFetching || isError}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Unassigned</option>
        {value && !areas.some(({ id }) => id === value) && <option value={value}>Current area</option>}
        {areas.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </SelectInput>
    </Field>
  );
}
