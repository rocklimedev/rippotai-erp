import { VideoLinksField } from '@/components/VideoLinks';
import LayoutArrowEditor from './LayoutArrowEditor';
import { appAlert, appConfirm } from '@/lib/app-dialog';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Image as ImageIcon, Pencil, Ruler, Upload, X, ShieldCheck } from 'lucide-react';
import {
  commitRoomDraft,
  changeRoomField,
  parseFeetInches,
  formatFeetInches,
  roomFeetInchesDraft,
} from '@/hooks/site-recce-form-helpers';

import { Button, Field, TextInput, TextArea, FormActions } from '@/components/inos';
import {
  DocFormLayout,
  DocSection,
  ProjectPicker,
  Choices,
  OptionSelect,
  RowCard,
  IconButton,
  AddRowButton,
  EmptyRows,
  KV,
  isFilled,
  slugId,
  useAutosaveNote,
} from '@/components/forms/crm-form-ui';

// ============================================================
// EMPTY VALUES
// ============================================================

const EMPTY_ROOM = {
  room_name: '',
  room_number: '',
  room_type: 'OTHER',
  length: '',
  width: '',
  height: '',
  area: '',
  measurement_unit: 'FT',
  existing_flooring: '',
  existing_ceiling: '',
  notes: '',
};

const ROOM_TYPE_OPTIONS = [
  { value: 'LIVING_DINING', label: 'Living / Dining' },
  { value: 'MASTER_BEDROOM', label: 'Master Bedroom' },
  { value: 'BEDROOM', label: 'Bedroom' },
  { value: 'KITCHEN', label: 'Kitchen' },
  { value: 'BATHROOM', label: 'Bathroom' },
  { value: 'BALCONY', label: 'Balcony' },
  { value: 'OTHER', label: 'Other' },
];

const getRoomTypeLabel = (type) => {
  const found = ROOM_TYPE_OPTIONS.find((o) => o.value === type);
  return found ? found.label : type || 'Other';
};

const EMPTY_PHOTO = {
  room_id: '',
  shot_number: 1,
  photo_url: '',
  photo_file_name: '',
  layout_image_url: '',
  marking_image_url: '',
  layout_file_name: '',
  standing_position: '',
  camera_direction: '',
  notes: '',
};

// ============================================================
// HELPERS
// ============================================================

const isEmpty = (value) => {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  return false;
};

const withUnit = (value, unit) =>
  isEmpty(value)
    ? ''
    : unit === 'FT'
      ? formatFeetInches(value)
      : `${value}${unit ? ` ${String(unit).toLowerCase()}` : ''}`;

// ============================================================
// PREVIEW
// ============================================================

function Preview({ label, url, children }) {
  if (!url) return null;

  return (
    <div className="crmf-thumb crmf-thumb--recce">
      <div className="crmf-thumb__img">
        <img
          src={url}
          alt={label}
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
        />
        {children}
      </div>
      <div className="crmf-thumb__foot inos-hint">{label}</div>
    </div>
  );
}

// ============================================================
// UPLOAD BUTTON (file input styled as a secondary button)
// ============================================================

function UploadButton({ label, busy, disabled, accept, onFile }) {
  return (
    <label
      className="inos-btn inos-btn--secondary"
      style={{
        width: 'fit-content',
        opacity: disabled ? 0.5 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      <Upload aria-hidden />
      <span>{busy ? 'Uploading…' : label}</span>
      <input
        type="file"
        accept={accept}
        hidden
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = '';
        }}
      />
    </label>
  );
}

function AccompaniedByInput({ value, options, onChange }) {
  const [otherSelected, setOtherSelected] = useState(false);
  const knownValue = value === 'Self' || options.some((option) => option.value === value);
  const isOther = otherSelected || Boolean(value && !knownValue);
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <OptionSelect
        value={isOther ? '__other__' : value}
        options={[
          { value: 'Self', label: 'Self' },
          ...options,
          { value: '__other__', label: 'Other' },
        ]}
        placeholder="Select Accompanying Person"
        onChange={(selected) => {
          setOtherSelected(selected === '__other__');
          onChange(selected === '__other__' ? '' : selected);
        }}
      />
      {isOther && (
        <TextInput
          aria-label="Other Accompanying Person"
          placeholder="Enter Accompanying person's Name"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}

function ExistingSiteLayouts({ images, onChange, onFileUpload, busy, onBusyChange }) {
  const [dragging, setDragging] = useState(false);
  const uploadInProgress = useRef(false);
  const disabled = busy || !onFileUpload;
  const uploadFiles = async (files) => {
    if (!files.length || disabled || uploadInProgress.current) return;
    uploadInProgress.current = true;
    onBusyChange(true);
    const uploaded = [];
    try {
      for (const file of files) {
        if (!file.type.startsWith('image/'))
          throw new Error('Choose image files for the site layouts.');
        const url = await onFileUpload(file, 'layout');
        if (!url) throw new Error(`Could not upload ${file.name}.`);
        uploaded.push(url);
      }
    } catch (error) {
      await appAlert(error.message || 'Could not upload the site layouts. Please try again.');
    } finally {
      if (uploaded.length) onChange([...images, ...uploaded]);
      onBusyChange(false);
      uploadInProgress.current = false;
    }
  };

  return (
    <div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          uploadFiles(Array.from(event.dataTransfer.files || []));
        }}
        aria-busy={busy}
        style={{
          border: `2px dashed ${dragging && !disabled ? 'var(--primary, #0D3D2F)' : 'var(--border, #cbd5e1)'}`,
          borderRadius: 8,
          padding: 24,
          textAlign: 'center',
          background: dragging && !disabled ? 'var(--surface-2, #f1f5f9)' : undefined,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <p style={{ marginBottom: 12 }} role="status">
          {busy ? 'Uploading layouts…' : 'Drag and drop layout images here, or browse files.'}
        </p>
        <label className="inos-btn inos-btn--secondary" style={{ width: 'fit-content' }}>
          <Upload aria-hidden />
          {busy ? 'Uploading...' : 'Upload Layouts'}
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            aria-label="Upload Existing Site Layout Images"
            disabled={disabled}
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = '';
              uploadFiles(files);
            }}
          />
        </label>
        <p className="inos-hint" style={{ marginTop: 8 }}>
          You can add multiple layout images at once.
        </p>
      </div>
      <div className="inos-form-grid" style={{ marginTop: 16 }}>
        {images.map((url, index) => (
          <div key={`${url}-${index}`}>
            <Preview label={`Existing site layout ${index + 1}`} url={url} />
            <IconButton
              label={`Remove layout ${index + 1}`}
              disabled={busy}
              onClick={() => onChange(images.filter((_, i) => i !== index))}
            >
              <X />
            </IconButton>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// ROOM EDITOR
// ============================================================

function RoomEditor({ room, onChange, onCancel, onSave, onFileUpload }) {
  const [pendingUploads, setPendingUploads] = useState(0);
  const upload = async (file, type) => {
    setPendingUploads((count) => count + 1);
    try {
      return await onFileUpload(file, type);
    } finally {
      setPendingUploads((count) => count - 1);
    }
  };
  const update = (key, value) => {
    onChange((current) => changeRoomField(current, key, value));
  };

  return (
    <RowCard
      title={room?.id ? 'Edit Room' : 'New Room'}
      meta="Name the room and record its measurements"
      actions={
        <IconButton label="Close" onClick={onCancel} disabled={pendingUploads > 0}>
          <X />
        </IconButton>
      }
    >
      <div className="inos-form-grid">
        <Field label="Room Name" required>
          <TextInput
            value={room.room_name || ''}
            placeholder="e.g. Master bedroom"
            autoFocus
            onChange={(e) => update('room_name', e.target.value)}
          />
        </Field>

        <Field label="Room Type" full>
          <OptionSelect
            value={room.room_type || 'OTHER'}
            options={ROOM_TYPE_OPTIONS}
            onChange={(value) => update('room_type', value)}
          />
        </Field>

        {room.room_type === 'OTHER' && (
          <Field label="Other Room Type" required full>
            <TextInput
              value={room.room_type_other || ''}
              placeholder="e.g. Study or prayer room"
              onChange={(e) => update('room_type_other', e.target.value)}
            />
          </Field>
        )}
      </div>

      <div className="inos-form-grid inos-form-grid--3">
        {[
          ['length', 'Length', 'e.g. 14'],
          ['width', 'Width', 'e.g. 12'],
          ['height', 'Height', 'e.g. 10'],
        ].map(([key, label]) => (
          <Field
            key={key}
            label={label}
            hint={'Feet and inches, e.g. 7\'-6" or 7i-6ii. 12 inches = 1 foot.'}
          >
            <TextInput
              type="text"
              value={room[key] ?? ''}
              placeholder={'e.g. 7\'-6"'}
              aria-label={`${label} in feet and inches`}
              invalid={
                Boolean(String(room[key] ?? '').trim()) &&
                !Number.isFinite(parseFeetInches(room[key]))
              }
              onChange={(e) => update(key, e.target.value)}
            />
          </Field>
        ))}
        <Field label="Area (sq ft)" hint="Calculated from length × width.">
          <label className="crmf-check">
            <input
              type="checkbox"
              checked={Boolean(room._manualArea)}
              onChange={(event) => update('_manualArea', event.target.checked)}
            />
            Enter Area Manually
          </label>
          <TextInput
            type="number"
            min="0"
            step="0.01"
            aria-label="Room Area in Square Feet"
            value={room.area ?? ''}
            readOnly={!room._manualArea}
            onChange={(event) => update('area', event.target.value)}
          />
        </Field>
      </div>

      <div className="inos-form-grid">
        <Field label="Existing Flooring">
          <TextInput
            value={room.existing_flooring || ''}
            placeholder="e.g. Italian marble"
            onChange={(e) => update('existing_flooring', e.target.value)}
          />
        </Field>

        <Field label="Existing Ceiling">
          <TextInput
            value={room.existing_ceiling || ''}
            placeholder="e.g. POP false ceiling"
            onChange={(e) => update('existing_ceiling', e.target.value)}
          />
        </Field>

        <Field label="Notes" full>
          <TextArea
            rows={3}
            value={room.notes || ''}
            placeholder="Site observations for this room, e.g. seepage near window"
            onChange={(e) => update('notes', e.target.value)}
          />
        </Field>
      </div>

      <div className="crmf-rows">
        {(room._photos || []).map((photo) => (
          <PhotoEditor
            key={photo.id}
            photo={photo}
            rooms={[]}
            embedded
            onChange={(updated) =>
              onChange((current) =>
                current
                  ? {
                      ...current,
                      _photos: current._photos.map((item) =>
                        item.id === photo.id
                          ? typeof updated === 'function'
                            ? updated(item)
                            : updated
                          : item,
                      ),
                    }
                  : current,
              )
            }
            onCancel={() =>
              onChange((current) => ({
                ...current,
                _photos: current._photos.filter((item) => item.id !== photo.id),
              }))
            }
            onFileUpload={onFileUpload ? upload : undefined}
          />
        ))}
        <AddRowButton
          onClick={() =>
            onChange((current) => ({
              ...current,
              _photos: [
                ...(current._photos || []),
                {
                  ...EMPTY_PHOTO,
                  id: crypto.randomUUID(),
                  room_id: current.id || current._draftId,
                  shot_number: (current._photos?.length || 0) + 1,
                },
              ],
            }))
          }
        >
          Add Room Photo / Layout
        </AddRowButton>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <Button variant="ghost" onClick={onCancel} disabled={pendingUploads > 0}>
          Cancel
        </Button>
        <Button
          variant="primary"
          onClick={onSave}
          disabled={
            pendingUploads > 0 ||
            ['length', 'width', 'height'].some(
              (key) =>
                String(room[key] ?? '').trim() && !Number.isFinite(parseFeetInches(room[key])),
            ) ||
            (room.area !== '' &&
              room.area != null &&
              (!Number.isFinite(Number(room.area)) || Number(room.area) < 0)) ||
            !room?.room_name?.trim() ||
            (room.room_type === 'OTHER' && !room.room_type_other?.trim()) ||
            (room._photos || []).some(
              (photo) => !photo.shot_number || (!photo.photo_url && !photo.layout_image_url),
            )
          }
        >
          {room?.id ? 'Update Room' : 'Add Room'}
        </Button>
      </div>
    </RowCard>
  );
}

// ============================================================
// PHOTO EDITOR
// ============================================================

function PhotoEditor({ photo, rooms, onChange, onCancel, onSave, onFileUpload, embedded = false }) {
  const [uploading, setUploading] = useState(null);
  const [editingLayout, setEditingLayout] = useState(null);
  const localLayout = useRef(null);

  const update = (key, value) => {
    onChange({
      ...photo,
      [key]: value,
    });
  };

  const originalUrl = photo.layout_annotations?.originalUrl || photo.layout_image_url;
  const uploadFile = async (file, type, annotations = null) => {
    if (!file || !onFileUpload || uploading) return;
    const urlField = type === 'photo' ? 'photo_url' : `${type}_image_url`;

    try {
      setUploading(type);
      const url = await onFileUpload(file, type);
      if (!url) return;
      if (type === 'layout' && !annotations) localLayout.current = { url, file };

      onChange((prev) => ({
        ...prev,
        [urlField]: url,
        ...(type === 'layout' && { layout_annotations: annotations }),
        ...(type !== 'marking' && { [`${type}_file_name`]: file.name }),
      }));
      return true;
    } catch (error) {
      console.error(`Failed to upload ${type}:`, error);

      if (!editingLayout) await appAlert(`Failed to upload ${type} image. Please try again.`);
    } finally {
      setUploading(null);
    }
  };

  const roomOptions = rooms.map((room) => ({
    value: String(room.id),
    label: `${room.room_name}${room.room_number ? ` · ${room.room_number}` : ''}`,
  }));

  return (
    <RowCard
      title={photo?.id ? 'Edit Photo / Layout Shot' : 'New Photo / Layout Shot'}
      meta="Link the photo or layout to a room"
      actions={
        <IconButton label="Close" onClick={onCancel}>
          <X />
        </IconButton>
      }
    >
      <div className="inos-form-grid">
        {!embedded && (
          <Field label="Room" required>
            <OptionSelect
              value={photo.room_id || ''}
              options={roomOptions}
              placeholder="Select a Room"
              onChange={(value) => update('room_id', value)}
            />
          </Field>
        )}

        <Field
          label="Actual Photo"
          hint={
            !onFileUpload ? 'File upload is not configured.' : 'JPG or PNG from the site visit.'
          }
        >
          {photo.photo_url && (
            <Preview label={photo.photo_file_name || 'Current Photo'} url={photo.photo_url} />
          )}
          <UploadButton
            label={photo.photo_url ? 'Replace Photo' : 'Upload Photo'}
            busy={uploading === 'photo'}
            disabled={Boolean(uploading) || !onFileUpload}
            accept="image/*"
            onFile={(file) => uploadFile(file, 'photo')}
          />
        </Field>

        <Field
          label="Layout Image"
          hint="Marked-up plan showing the camera position. Image or PDF."
        >
          {photo.layout_image_url && (
            <Preview
              label={photo.layout_file_name || 'Current Layout'}
              url={photo.layout_image_url}
            >
              {!/\.pdf(?:$|[?#])/i.test(photo.layout_file_name || photo.layout_image_url) && (
                <button
                  type="button"
                  aria-label="Edit Layout Arrows"
                  title="Edit Layout Arrows"
                  className="absolute right-2 top-2 grid size-10 cursor-pointer place-items-center rounded-full border-0 bg-white text-slate-800 shadow-md hover:bg-slate-100 disabled:opacity-50"
                  disabled={Boolean(uploading) || !onFileUpload}
                  onClick={() => {
                    const local = localLayout.current;
                    setEditingLayout(local?.url === originalUrl ? local.file : originalUrl);
                  }}
                >
                  <Pencil size={18} aria-hidden />
                </button>
              )}
            </Preview>
          )}
          <UploadButton
            label={photo.layout_image_url ? 'Replace Layout' : 'Upload Layout'}
            busy={uploading === 'layout'}
            disabled={Boolean(uploading) || !onFileUpload}
            accept="image/*,.pdf"
            onFile={(file) => uploadFile(file, 'layout')}
          />
          {editingLayout && (
            <LayoutArrowEditor
              source={editingLayout}
              initialArrows={photo.layout_annotations?.arrows}
              onSave={(file, arrows) => uploadFile(file, 'layout', { originalUrl, arrows })}
              onClose={() => setEditingLayout(null)}
            />
          )}
        </Field>

        <Field
          label="Shot Marking Image"
          hint="Appears as a small image at the right edge of the shot."
        >
          {photo.marking_image_url && (
            <Preview label="Current Marking" url={photo.marking_image_url} />
          )}
          <div className="flex flex-wrap gap-2">
            <UploadButton
              label={photo.marking_image_url ? 'Replace Marking' : 'Upload Marking'}
              busy={uploading === 'marking'}
              disabled={Boolean(uploading) || !onFileUpload}
              accept="image/*"
              onFile={(file) => uploadFile(file, 'marking')}
            />
            {photo.marking_image_url && (
              <Button
                type="button"
                variant="ghost"
                disabled={Boolean(uploading)}
                onClick={() => update('marking_image_url', '')}
              >
                Remove Marking
              </Button>
            )}
          </div>
        </Field>

        <Field label="Notes" full>
          <TextArea
            rows={3}
            value={photo.notes || ''}
            placeholder="What this shot shows, e.g. existing wiring on east wall"
            onChange={(e) => update('notes', e.target.value)}
          />
        </Field>
      </div>

      {!embedded && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={onSave}
            disabled={!photo?.room_id || !photo?.shot_number || Boolean(uploading)}
          >
            {photo?.id ? 'Update Shot' : 'Add Shot'}
          </Button>
        </div>
      )}
    </RowCard>
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export function SiteRecceSectionForm({
  title,
  subtitle,
  sections,
  values,
  onFieldChange,
  projects,
  projectId,
  onProjectChange,
  onSubmit,
  isSubmitting,
  renderSection,
  children,
  onFileUpload,
  crumbs,
  submitLabel,
  onSaveDraft,
  onCancel,
}) {
  const navigate = useNavigate();
  const autosaveNote = useAutosaveNote(values);

  const [editingRoom, setEditingRoom] = useState(null);
  const [editingPhoto, setEditingPhoto] = useState(null);

  const rooms = Array.isArray(values?.rooms) ? values.rooms : [];

  const photos = Array.isArray(values?.photos) ? values.photos : [];
  const [uploadingSiteLayouts, setUploadingSiteLayouts] = useState(false);

  const filledCount = useMemo(() => {
    let count = 0;

    Object.entries(values || {}).forEach(([key, val]) => {
      if (key === 'rooms' || key === 'photos') {
        return;
      }

      if (Array.isArray(val)) {
        count += val.length > 0 ? 1 : 0;
      } else if (typeof val === 'object' && val !== null) {
        count += Object.values(val).filter(
          (v) => v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0),
        ).length;
      } else if (!isEmpty(val)) {
        count++;
      }
    });

    count += rooms.length;
    count += photos.length;

    return count;
  }, [values, rooms.length, photos.length]);

  const handleFieldChange = (sectionTitle, key, value) => {
    onFieldChange(sectionTitle, key, value);
  };

  // ============================================================
  // ROOMS
  // ============================================================

  const handleAddRoom = () => {
    setEditingRoom({
      ...EMPTY_ROOM,
      id: null,
      _draftId: crypto.randomUUID(),
      _photos: [],
      sort_order: rooms.length,
    });
  };

  const handleEditRoom = (room) => {
    setEditingRoom({
      ...roomFeetInchesDraft(room),
      _photos: photos
        .filter((photo) => String(photo.room_id) === String(room.id))
        .map((photo) => ({ ...photo })),
    });
  };

  const handleDeleteRoom = async (roomId) => {
    const hasPhotos = photos.some((photo) => String(photo.room_id) === String(roomId));

    if (hasPhotos) {
      const confirmed = await appConfirm(
        'This room has photos/layout shots attached to it. Delete the room and its photos?',
      );

      if (!confirmed) return;

      const remainingPhotos = photos.filter((photo) => String(photo.room_id) !== String(roomId));

      onFieldChange('Room Photos & Layout References', 'photos', remainingPhotos);
    }

    const remainingRooms = rooms.filter((room) => String(room.id) !== String(roomId));

    onFieldChange('Room-Wise Measurements', 'rooms', remainingRooms);

    if (editingRoom && String(editingRoom.id) === String(roomId)) {
      setEditingRoom(null);
    }
  };

  const handleSaveRoom = () => {
    if (!editingRoom?.room_name?.trim()) {
      return;
    }

    const committed = commitRoomDraft(rooms, photos, editingRoom);
    onFieldChange('Room-Wise Measurements', 'rooms', committed.rooms);
    onFieldChange('Room Photos & Layout References', 'photos', committed.photos);

    setEditingRoom(null);
  };

  // ============================================================
  // PHOTOS
  // ============================================================

  const handleAddPhoto = () => {
    setEditingPhoto({
      ...EMPTY_PHOTO,
      id: null,
      shot_number: photos.length + 1,
    });
  };

  const handleEditPhoto = (photo) => {
    setEditingPhoto({
      ...photo,
    });
  };

  const handleDeletePhoto = async (photoId) => {
    const confirmed = await appConfirm('Are you sure you want to delete this photo/layout record?');

    if (!confirmed) return;

    const remainingPhotos = photos.filter((photo) => String(photo.id) !== String(photoId));

    onFieldChange('Room Photos & Layout References', 'photos', remainingPhotos);

    if (editingPhoto && String(editingPhoto.id) === String(photoId)) {
      setEditingPhoto(null);
    }
  };

  const handleSavePhoto = () => {
    if (!editingPhoto?.room_id || !editingPhoto?.shot_number) {
      return;
    }

    let nextPhotos;

    if (editingPhoto.id) {
      nextPhotos = photos.map((photo) =>
        String(photo.id) === String(editingPhoto.id) ? editingPhoto : photo,
      );
    } else {
      const newPhoto = {
        ...editingPhoto,
        id: `tmp-photo-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      };

      nextPhotos = [...photos, newPhoto];
    }

    onFieldChange('Room Photos & Layout References', 'photos', nextPhotos);

    setEditingPhoto(null);
  };

  // ============================================================
  // RESTRICTIONS
  // ============================================================

  const renderRestrictionTable = (section) => {
    const field = (section.fields || []).find((item) => item.type === 'restriction-table');

    if (!field) {
      return null;
    }

    const restrictions = Array.isArray(values?.[field.key]) ? values[field.key] : [];

    const updateRestrictions = (nextRestrictions) => {
      handleFieldChange(section.title, field.key, nextRestrictions);
    };

    const handleAddRestriction = () => {
      updateRestrictions([
        ...restrictions,
        {
          type: '',
          details: '',
        },
      ]);
    };

    const handleUpdateRestriction = (index, key, value) => {
      const nextRestrictions = restrictions.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [key]: value,
            }
          : item,
      );

      updateRestrictions(nextRestrictions);
    };

    const handleDeleteRestriction = (index) => {
      updateRestrictions(restrictions.filter((_, itemIndex) => itemIndex !== index));
    };

    return (
      <>
        {restrictions.length === 0 ? (
          <EmptyRows
            icon={ShieldCheck}
            title="No Site Restrictions Yet"
            text="Add society, RWA, access, working-hour, material movement or utility rules found during the recce."
          />
        ) : (
          <div className="crmf-rows">
            {restrictions.map((restriction, index) => (
              <RowCard
                key={restriction.id || `restriction-${index}`}
                index={index + 1}
                title={
                  (field.restrictionOptions || []).find(
                    (o) => String(o.value) === String(restriction?.type),
                  )?.label || 'New Restriction'
                }
                onRemove={() => handleDeleteRestriction(index)}
                removeLabel="Delete Restriction"
              >
                <div className="inos-form-grid">
                  <Field label="Restriction Type" required>
                    <OptionSelect
                      value={restriction?.type || ''}
                      options={field.restrictionOptions || []}
                      placeholder="Select Restriction"
                      onChange={(value) => handleUpdateRestriction(index, 'type', String(value))}
                    />
                  </Field>

                  <Field label="Details / Notes">
                    <TextInput
                      value={restriction?.details || ''}
                      placeholder="e.g. Work allowed 10am–6pm, no Sundays"
                      onChange={(event) =>
                        handleUpdateRestriction(index, 'details', event.target.value)
                      }
                    />
                  </Field>
                </div>
              </RowCard>
            ))}
          </div>
        )}

        <AddRowButton onClick={handleAddRestriction}>
          {restrictions.length ? field.addLabel || 'Add restriction' : 'Add First Restriction'}
        </AddRowButton>
      </>
    );
  };

  // ============================================================
  // RENDER ROOMS
  // ============================================================

  const renderRooms = () => {
    return (
      <>
        {rooms.length === 0 && !editingRoom ? (
          <EmptyRows
            icon={Ruler}
            title="No Rooms Yet"
            text="Add each room found during the recce with its dimensions."
          />
        ) : (
          <div className="crmf-rows">
            {rooms.map((room, index) =>
              editingRoom && editingRoom.id && String(editingRoom.id) === String(room.id) ? (
                <RoomEditor
                  key={room.id || index}
                  room={editingRoom}
                  onChange={setEditingRoom}
                  onCancel={() => setEditingRoom(null)}
                  onSave={handleSaveRoom}
                  onFileUpload={onFileUpload}
                />
              ) : (
                <RowCard
                  key={room.id || index}
                  index={index + 1}
                  title={room.room_name}
                  meta={
                    room.room_type === 'OTHER'
                      ? room.room_type_other || 'Other'
                      : getRoomTypeLabel(room.room_type)
                  }
                  onRemove={() => handleDeleteRoom(room.id)}
                  removeLabel="Delete Room"
                  actions={
                    <IconButton label="Edit Room" onClick={() => handleEditRoom(room)}>
                      <Pencil />
                    </IconButton>
                  }
                >
                  <KV
                    items={[
                      ['Length', withUnit(room.length, room.measurement_unit)],
                      ['Width', withUnit(room.width, room.measurement_unit)],
                      ['Height', withUnit(room.height, room.measurement_unit)],
                      [
                        'Area',
                        isFilled(room.area)
                          ? `${room.area} sq ${(room.measurement_unit || 'FT').toLowerCase()}`
                          : '',
                      ],
                      [
                        'Photos',
                        String(
                          photos.filter((photo) => String(photo.room_id) === String(room.id))
                            .length,
                        ),
                      ],
                      room.existing_flooring && ['Existing flooring', room.existing_flooring],
                      room.existing_ceiling && ['Existing ceiling', room.existing_ceiling],
                      room.notes && ['Notes', room.notes],
                    ]}
                  />
                </RowCard>
              ),
            )}
          </div>
        )}

        {editingRoom && !editingRoom.id && (
          <RoomEditor
            room={editingRoom}
            onChange={setEditingRoom}
            onCancel={() => setEditingRoom(null)}
            onSave={handleSaveRoom}
            onFileUpload={onFileUpload}
          />
        )}

        {!editingRoom && (
          <AddRowButton onClick={handleAddRoom}>
            {rooms.length ? 'Add Room' : 'Add First Room'}
          </AddRowButton>
        )}
      </>
    );
  };

  // ============================================================
  // RENDER PHOTOS
  // ============================================================

  const renderPhotos = () => {
    return (
      <>
        {rooms.length === 0 ? (
          <EmptyRows
            icon={ImageIcon}
            title="Add Rooms First"
            text="Every photo or layout shot is linked to a room from the section above."
          />
        ) : photos.length === 0 && !editingPhoto ? (
          <EmptyRows
            icon={ImageIcon}
            title="No Photos or Layouts Yet"
            text="Add the photographs and layout references from the site visit."
          />
        ) : (
          <div className="crmf-rows">
            {photos.map((photo, index) => {
              const room = rooms.find((item) => String(item.id) === String(photo.room_id));

              if (editingPhoto && editingPhoto.id && String(editingPhoto.id) === String(photo.id)) {
                return (
                  <PhotoEditor
                    key={photo.id || index}
                    photo={editingPhoto}
                    rooms={rooms}
                    onChange={setEditingPhoto}
                    onCancel={() => setEditingPhoto(null)}
                    onSave={handleSavePhoto}
                    onFileUpload={onFileUpload}
                  />
                );
              }

              return (
                <RowCard
                  key={photo.id || index}
                  index={photo.shot_number}
                  title={`Shot ${photo.shot_number}`}
                  meta={room?.room_name || 'Unknown room'}
                  onRemove={() => handleDeletePhoto(photo.id)}
                  removeLabel="Delete Shot"
                  actions={
                    <IconButton label="Edit Shot" onClick={() => handleEditPhoto(photo)}>
                      <Pencil />
                    </IconButton>
                  }
                >
                  {(photo.photo_url || photo.layout_image_url || photo.marking_image_url) && (
                    <div className="crmf-thumbs">
                      {photo.photo_url && <Preview label="Actual Photo" url={photo.photo_url} />}
                      {photo.layout_image_url && (
                        <Preview label="Layout" url={photo.layout_image_url} />
                      )}
                      {photo.marking_image_url && (
                        <Preview label="Marking" url={photo.marking_image_url} />
                      )}
                    </div>
                  )}
                  <KV items={[photo.notes && ['Notes', photo.notes]]} />
                </RowCard>
              );
            })}
          </div>
        )}

        {editingPhoto && !editingPhoto.id && (
          <PhotoEditor
            photo={editingPhoto}
            rooms={rooms}
            onChange={setEditingPhoto}
            onCancel={() => setEditingPhoto(null)}
            onSave={handleSavePhoto}
            onFileUpload={onFileUpload}
          />
        )}

        {!editingPhoto && rooms.length > 0 && (
          <AddRowButton onClick={handleAddPhoto}>
            {photos.length ? 'Add Shot' : 'Add First Shot'}
          </AddRowButton>
        )}
      </>
    );
  };

  // ============================================================
  // GENERIC FIELDS
  // ============================================================

  const renderFields = (section) => (
    <div className="inos-form-grid">
      {(section.fields || []).map((field) => {
        // restriction-table is handled
        // separately by renderSectionBody
        if (field.type === 'restriction-table') {
          return null;
        }
        if (field.showWhen && values?.[field.showWhen.field] !== field.showWhen.value) return null;

        const fieldValue = values?.[field.key] ?? '';
        const set = (value) => handleFieldChange(section.title, field.key, value);
        const options = field.options || [];
        const emptyOptions = field.type === 'select' && options.length === 0;

        return (
          <Field
            key={field.key}
            label={field.label}
            required={field.required}
            full={field.type === 'textarea'}
            hint={
              emptyOptions && field.key === 'site_engineer_id'
                ? 'No site engineers or site supervisors found.'
                : field.hint
            }
          >
            {field.type === 'accompanied-by' ? (
              <AccompaniedByInput value={fieldValue} options={options} onChange={set} />
            ) : field.type === 'textarea' ? (
              <TextArea
                rows={Math.min(field.rows || 3, 4)}
                value={fieldValue}
                placeholder={field.placeholder || ''}
                onChange={(e) => set(e.target.value)}
              />
            ) : field.type === 'date' ? (
              <TextInput type="date" value={fieldValue} onChange={(e) => set(e.target.value)} />
            ) : field.type === 'time' ? (
              <TextInput type="time" value={fieldValue} onChange={(e) => set(e.target.value)} />
            ) : field.type === 'select' ? (
              options.length > 0 && options.length <= 4 ? (
                <Choices
                  name={field.label}
                  value={fieldValue}
                  options={options}
                  columns={options.length}
                  onChange={set}
                />
              ) : (
                <OptionSelect
                  value={fieldValue}
                  options={options}
                  placeholder={emptyOptions ? 'None Available' : 'Select…'}
                  disabled={emptyOptions}
                  onChange={set}
                />
              )
            ) : (
              <TextInput
                type={field.type || 'text'}
                inputMode={field.type === 'number' ? 'decimal' : undefined}
                value={fieldValue}
                placeholder={field.placeholder || ''}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </Field>
        );
      })}
    </div>
  );

  // ============================================================
  // SECTION BODY
  // ============================================================

  const renderSectionBody = (section) => {
    if (section.type === 'existing-layouts') {
      return (
        <>
          <VideoLinksField
            links={values.video_links}
            onChange={(links) => handleFieldChange(section.title, 'video_links', links)}
          />
          <ExistingSiteLayouts
            images={values.existing_site_layouts || []}
            onChange={(images) => handleFieldChange(section.title, 'existing_site_layouts', images)}
            onFileUpload={onFileUpload}
            busy={uploadingSiteLayouts}
            onBusyChange={setUploadingSiteLayouts}
          />
        </>
      );
    }
    if (section.type === 'rooms') {
      return (
        <>
          {renderRooms()}
          <div className="mt-6">{renderPhotos()}</div>
        </>
      );
    }

    if (section.type === 'roomPhotos') {
      return renderPhotos();
    }

    if (section.fields?.some((field) => field.type === 'restriction-table')) {
      return renderRestrictionTable(section);
    }

    if (renderSection && section.type) {
      return renderSection(section);
    }

    return renderFields(section);
  };

  // ============================================================
  // SECTION COUNTS + COMPLETION
  // ============================================================

  const sectionCount = (section) => {
    if (section.type === 'rooms') return rooms.length;
    if (section.type === 'roomPhotos') return photos.length;
    const restrictionField = section.fields?.find((field) => field.type === 'restriction-table');
    if (restrictionField) {
      const v = values?.[restrictionField.key];
      return Array.isArray(v) ? v.length : 0;
    }
    return 0;
  };

  const sectionDone = (section) => {
    if (section.type === 'rooms' || section.type === 'roomPhotos') return sectionCount(section) > 0;
    if (section.fields?.some((field) => field.type === 'restriction-table'))
      return sectionCount(section) > 0;
    const fields = section.fields || [];
    const required = fields.filter((f) => f.required);
    if (required.length) return required.every((f) => isFilled(values?.[f.key]));
    return fields.some((f) => isFilled(values?.[f.key]));
  };

  const projectSectionId = 'sec-project';
  const nav = [
    { id: projectSectionId, label: 'Project', done: Boolean(projectId) },
    ...(sections || []).map((section, i) => ({
      id: slugId(section.key || section.title, i),
      label: section.title,
      done: sectionDone(section),
      count: sectionCount(section),
    })),
  ];

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <DocFormLayout
      crumbs={crumbs || [{ label: 'CRM', to: '/crm' }, { label: 'Forms' }, { label: 'Site Recce' }]}
      title={title}
      subtitle={subtitle}
      nav={nav}
    >
      <DocSection
        id={projectSectionId}
        step={1}
        title="Project"
        description="Which project was this site visit for?"
        done={Boolean(projectId)}
      >
        <ProjectPicker projects={projects || []} value={projectId} onChange={onProjectChange} />
      </DocSection>

      {(sections || []).map((section, index) => (
        <DocSection
          key={section.key || section.title}
          id={nav[index + 1].id}
          step={index + 2}
          title={section.title}
          description={section.description || SECTION_HINTS[section.title]}
          done={nav[index + 1].done}
        >
          {renderSectionBody(section)}
        </DocSection>
      ))}

      <FormActions
        note={
          editingRoom || editingPhoto
            ? 'Save or cancel the open room / photo before saving the site recce.'
            : autosaveNote || `${filledCount} item${filledCount !== 1 ? 's' : ''} completed`
        }
        extra={
          onSaveDraft && (
            <Button
              variant="secondary"
              onClick={onSaveDraft}
              disabled={uploadingSiteLayouts || Boolean(editingRoom || editingPhoto)}
            >
              Save Draft
            </Button>
          )
        }
        onCancel={onCancel || (() => navigate(-1))}
        submitLabel={
          isSubmitting
            ? 'Saving…'
            : submitLabel ||
              (title?.includes('Recce') || title?.includes('recce')
                ? 'Save site recce'
                : 'Generate brief')
        }
        submitDisabled={
          isSubmitting || uploadingSiteLayouts || Boolean(editingRoom || editingPhoto)
        }
        onSubmit={onSubmit}
      />

      {children}
    </DocFormLayout>
  );
}

// One-line guidance for sections that don't define a description.
const SECTION_HINTS = {
  'General Information': 'When the visit happened and who was there.',
  'Property Details': 'Size, layout and type of the property.',
  'Site Access & Material Movement': 'How people and material get to the site.',
  'Site Utilities': 'Water, power and drainage available on site.',
  'Existing Site Condition': 'What the site looks like today.',
};

export default SiteRecceSectionForm;
