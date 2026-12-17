import { useState } from 'react';
import { useNotifyDrawingCategoryMutation } from '@/api/documents/drawing.api';

export default function DrawingReminder({ projectId, projectName, category }) {
  const [confirming, setConfirming] = useState(false);
  const [notify, { isLoading, data, error, reset }] = useNotifyDrawingCategoryMutation();

  function send() {
    setConfirming(false);
    notify({ projectId, typeId: category.id });
  }

  return (
    <>
      <button
        type="button"
        className="ds-category-notify"
        aria-label={`Notify designers about ${category.name}`}
        aria-expanded={confirming}
        disabled={isLoading}
        onClick={() => {
          reset();
          setConfirming(!confirming);
        }}
      >
        {isLoading ? 'Sending…' : 'Notify'}
      </button>
      {confirming && (
        <div className="ds-reminder-feedback">
          <span>
            Notify architects and interior designers assigned to {projectName || 'this project'} about {category.name}?
            {' '}If none are eligible, all eligible architects and interior designers across the organisation will be notified.
          </span>
          <button type="button" onClick={send}>Send</button>
          <button type="button" onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      )}
      {error && (
        <div className="ds-reminder-feedback" role="alert">
          {String(error.data?.message || 'Could not send the reminder. Check your connection and try again.')}
        </div>
      )}
      {data && (
        <div className="ds-reminder-feedback" role="status">
          {data.count === 0
            ? 'No eligible architects or interior designers were found in the organisation.'
            : data.usedFallback
              ? `No eligible project assignees. Notified all eligible architects and interior designers (${data.count}).`
              : `Notified ${data.count} project team member${data.count === 1 ? '' : 's'}.`}
        </div>
      )}
    </>
  );
}
