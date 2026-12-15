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
        aria-label={`Notify project designers about ${category.name}`}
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
          <span>Notify architects and interior designers assigned to {projectName || 'this project'} about {category.name}?</span>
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
            ? 'No eligible architects or interior designers are assigned to this project.'
            : `Notified ${data.count} team member${data.count === 1 ? '' : 's'}.`}
        </div>
      )}
    </>
  );
}
