import { Button, Field, SelectInput, TextInput } from '@/components/inos';
import DrawingAreaFilter from './DrawingAreaFilter';
import { drawingFilterOptions, EMPTY_DRAWING_FILTERS } from './drawingFilters';
import './drawing-advanced-filters.css';

export default function DrawingAdvancedFilters({ rows, categoryOptions, filters, onChange, panelId, expanded }) {
  const { uploaders, categories, areas } = drawingFilterOptions(rows, categoryOptions);
  const active = Object.values(filters).filter(Boolean).length;
  const invalidDates = Boolean(filters.from && filters.to && filters.from > filters.to);
  const set = (key, value) => onChange({ ...filters, [key]: value });

  const Panel = panelId ? "div" : "details";
  return (
    <Panel className="drawing-advanced-filters" id={panelId} hidden={panelId && !expanded}>
      {!panelId && <summary>Advanced Filters{active > 0 && ` (${active})`}</summary>}
      <div className="drawing-advanced-filters__fields">
        <Field label="Uploaded by">
          <SelectInput aria-label="Uploaded by" value={filters.uploader} onChange={(event) => set('uploader', event.target.value)}>
            <option value="">All uploaders</option>
            {filters.uploader && !uploaders.some(([id]) => id === filters.uploader) && <option value={filters.uploader}>Selected uploader</option>}
            {uploaders.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Uploaded from">
          <TextInput type="date" aria-label="Uploaded from" value={filters.from} max={filters.to || undefined}
            onChange={(event) => set('from', event.target.value)} />
        </Field>
        <Field label="Uploaded Through" error={invalidDates ? 'Choose a date on or after the start date.' : undefined}>
          <TextInput type="date" aria-label="Uploaded Through" value={filters.to} min={filters.from || undefined}
            onChange={(event) => set('to', event.target.value)} />
        </Field>
        <Field label="Category">
          <SelectInput aria-label="Category" value={filters.category} onChange={(event) => set('category', event.target.value)}>
            <option value="">All categories</option>
            {filters.category && !categories.some(([id]) => id === filters.category) && <option value={filters.category}>Selected category</option>}
            {categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Area">
          <DrawingAreaFilter
            names={areas}
            value={filters.area}
            onChange={(value) => set('area', value)}
          />
        </Field>
        <Button size="sm" variant="ghost" disabled={!active} onClick={() => onChange(EMPTY_DRAWING_FILTERS)}>
          Clear Advanced Filters
        </Button>
      </div>
    </Panel>
  );
}
