import { useState } from 'react';
import { useCreateVendorMutation } from '@/api/vendors/vendor.api';
import { usePermission } from '@/hooks/use-permission';
import { Button, Field, SelectInput, TextInput } from '@/components/inos';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

const digits = (value) => String(value || '').replace(/\D/g, '');

export default function ComparisonVendorDialog({ trade, current, directory, query, onLink, onClose }) {
  const canCreate = usePermission('vendors', 'create');
  const [createVendor, { isLoading }] = useCreateVendorMutation();
  const [choice, setChoice] = useState('');
  const [name, setName] = useState(current?.custom && current.name !== 'New vendor' ? current.name : '');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const creating = choice === 'new';
  const duplicate = creating && digits(phone) && digits(phone) !== '0000000' && directory.find(
    (entry) => digits(entry.contact_number) === digits(phone),
  );

  async function submit(event) {
    event.preventDefault();
    if (isLoading || duplicate) return;
    setError('');
    try {
      let source = directory.find((entry) => String(entry.id) === choice);
      if (creating) {
        const result = await createVendor({ name: name.trim(), contact_number: phone.trim() || '0000000' }).unwrap();
        source = result?.data ?? result;
        toast.success('Vendor created in the directory.');
      }
      if (!source?.id) throw new Error('Select a directory vendor.');
      onLink(source);
      onClose();
    } catch (err) {
      setError([err?.data?.message || err.message || 'Could not add vendor.'].flat().join(' '));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !isLoading) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{current ? 'Link vendor' : 'Add vendor'}</DialogTitle>
          <DialogDescription>
            {current ? `Keep the rates and notes for ${current.name} in ${trade.name}.` : `Add a quote to ${trade.name}.`}
            {' '}Save the comparison to keep the link.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <Field label="Directory vendor">
            <SelectInput required aria-label="Directory vendor" placeholder="Select a vendor"
              disabled={isLoading || query.isLoading} value={choice}
              onChange={(event) => { setChoice(event.target.value); setError(''); }}>
              {canCreate && <option value="new">+ Create new vendor</option>}
              {directory.map((entry) => (
                <option key={entry.id} value={entry.id}
                  disabled={trade.vendors.some((vendor) => vendor.id === String(entry.id))}>
                  {[entry.name, entry.company_name, entry.contact_number].filter(Boolean).join(' · ')}
                </option>
              ))}
            </SelectInput>
          </Field>
          {query.isError && <p role="alert">Directory unavailable. <Button onClick={query.refetch}>Retry</Button></p>}
          {creating && (
            <>
              <Field label="Vendor name">
                <TextInput required maxLength={255} value={name} disabled={isLoading}
                  onChange={(event) => setName(event.target.value)} />
              </Field>
              <Field label="Contact number (optional)">
                <TextInput type="tel" placeholder="0000000 if left blank" maxLength={20} value={phone} disabled={isLoading}
                  onChange={(event) => setPhone(event.target.value)} />
              </Field>
              <p className="text-sm text-muted-foreground">
                Creating a vendor saves it in the directory immediately, even if you discard this comparison.
              </p>
              {duplicate && <p role="alert">This number belongs to {duplicate.name}. Select the existing vendor.</p>}
            </>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button disabled={isLoading} onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={isLoading}
              disabled={!choice || isLoading || Boolean(duplicate) || (creating && (!name.trim() || (phone.trim() && !digits(phone))))}>
              {creating ? 'Create and link' : current ? 'Link vendor' : 'Add vendor'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
