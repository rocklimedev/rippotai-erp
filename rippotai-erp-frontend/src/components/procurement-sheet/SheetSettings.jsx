import { useState } from 'react';
import { Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SHEET_COLUMNS, customColumnIndex } from './columns';

const labels = { ...SHEET_COLUMNS, name: 'Name', code: 'Code' };

export default function SheetSettings({ sheet, order, onApply, editing = false }) {
  const category = sheet.name;
  const hidden = sheet.hiddenFields ?? [];
  const fields = order.map((key) => ({
    key,
    label: labels[key] ?? sheet.customFields[customColumnIndex(key)],
  }));
  const [draft, setDraft] = useState(null);
  const [isLoading, setLoading] = useState(false);
  const selected = draft ?? hidden;
  const canApply = fields.some(({ key }) =>
    key !== 'name' && key !== 'code' && !selected.includes(key));

  async function apply() {
    setLoading(true);
    try {
      await onApply(selected);
      setDraft(null);
      if (!editing) toast.success('Sheet settings saved.');
    } catch (error) {
      toast.error(error?.data?.message || 'Unable to save sheet settings.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Popover open={draft !== null} onOpenChange={(open) => setDraft(open ? hidden : null)}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Settings2 className="mr-2 h-4 w-4" />
          Procurement Sheet Settings
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <div className="flex items-center justify-between">
          <strong className="text-sm">Visible fields</strong>
          <Button type="button" size="sm" variant="ghost" onClick={() => setDraft([])}>Show all</Button>
        </div>
        <p className="mb-2 text-sm text-muted-foreground">
          Applies to <strong>{category}</strong> in this procurement only, for everyone.
          {editing && ' Save the procurement to keep these changes.'}
        </p>
        <div className="max-h-[45vh] overflow-y-auto">
          {fields.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-2 rounded p-2 text-sm hover:bg-muted">
              <input type="checkbox" checked={!selected.includes(key)}
                disabled={isLoading}
                onChange={() => setDraft(selected.includes(key)
                  ? selected.filter((item) => item !== key)
                  : [...selected, key])} />
              {label}
            </label>
          ))}
        </div>
        {!canApply && <p role="alert" className="text-sm">Keep at least one editor field visible.</p>}
        <div className="mt-3 flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={isLoading} onClick={() => setDraft(null)}>Cancel</Button>
          <Button type="button" disabled={isLoading || !canApply} onClick={apply}>
            {isLoading ? 'Saving…' : editing ? 'Apply' : 'Save settings'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
