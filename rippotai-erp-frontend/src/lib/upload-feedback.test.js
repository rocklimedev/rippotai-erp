import assert from 'node:assert/strict';
import test from 'node:test';
import { requestErrorMessage, uploadSizeWarning } from './upload-feedback.js';

test('warns only when a file exceeds 500 MB', () => {
  const file = { name: 'plan.pdf', size: 500 * 1024 * 1024 };
  assert.equal(uploadSizeWarning(file), undefined);
  assert.match(uploadSizeWarning({ ...file, size: file.size + 1 }), /plan\.pdf.*500 MB/);
  assert.equal(uploadSizeWarning(null), undefined);
});

test('explains upload size rejection from both API and proxy responses', () => {
  for (const error of [{ status: 413 }, { status: 'PARSING_ERROR', originalStatus: 413 }]) {
    assert.match(requestErrorMessage(error, 'Upload failed', { upload: true }), /500 MB.*smaller file/);
  }
});

test('shows actionable server details and uses an operation-specific fallback', () => {
  const fallback = 'Could not upload the drawing. Try again.';
  assert.equal(requestErrorMessage({ data: { message: ['Invalid drawing number.', 'Title is required.'] } }, fallback),
    'Invalid drawing number. Title is required.');
  assert.equal(requestErrorMessage({ data: { detail: 'Revision already exists.' } }, fallback), 'Revision already exists.');
  assert.equal(requestErrorMessage({ status: 500, data: { message: 'Internal server error' } }, fallback), fallback);
  assert.match(requestErrorMessage({ status: 401 }, fallback), /Sign in/);
  assert.match(requestErrorMessage({ status: 403 }, fallback), /permission/);
  assert.match(requestErrorMessage({ status: 'FETCH_ERROR' }, fallback), /connection/);
  assert.match(requestErrorMessage({ status: 'TIMEOUT_ERROR' }, fallback), /timed out/);
  assert.match(requestErrorMessage({ status: 429 }, fallback), /Wait a minute/);
});
