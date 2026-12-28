import test from 'node:test';
import assert from 'node:assert/strict';
import { duplicateFolderNames, filterStagingFiles, groupDesignFolders, stagingCounts } from './project-file-manager-model.js';

test('design folders are grouped without dropping or merging real folders', () => {
  const entries = [
    { id: '1', name: 'Client Brief' }, { id: '2', name: 'Pre Design' },
    { id: '3', name: 'Estimate' }, { id: '4', name: 'Estimate' },
    { id: '5', name: 'Material Palette' }, { id: '6', name: 'Drawings' },
    { id: '7', name: 'Miscellaneous' },
  ];
  const groups = groupDesignFolders(entries);
  assert.deepEqual(groups.map((group) => group.label), ['Brief and site', 'Contracts, planning and costs', 'Design and drawings', 'Other documents']);
  assert.deepEqual(groups.flatMap((group) => group.entries.map(({ id }) => id)), ['1', '2', '3', '4', '5', '6', '7']);
  assert.deepEqual([...duplicateFolderNames(entries)], ['3', '4']);
  assert.deepEqual(groupDesignFolders([]), []);
});

test('staging filters combine project ID, search and transfer status', () => {
  const files = [
    { id: '1', projectId: 'a', projectName: 'Same Name', name: 'Site Recce.pdf', revision: 0, status: 'uploaded' },
    { id: '2', projectId: 'a', projectName: 'Same Name', name: 'Layout.pdf', revision: 'Rev 1', status: 'pending' },
    { id: '3', projectId: 'b', projectName: 'Same Name', name: 'Layout.pdf', status: 'retry' },
    { id: '4', projectId: 'b', projectName: 'Same Name', name: 'Brief.pdf', status: 'blocked' },
  ];
  assert.deepEqual(filterStagingFiles(files, 'a', 'pending', 'layout').map(({ id }) => id), ['2']);
  assert.deepEqual(filterStagingFiles(files, 'b', 'attention', ' SAME NAME ').map(({ id }) => id), ['3', '4']);
  assert.deepEqual(filterStagingFiles(files, '', 'uploaded', '0').map(({ id }) => id), ['1']);
  assert.deepEqual(stagingCounts(filterStagingFiles(files, 'a', 'all', '')), { all: 2, pending: 1, attention: 0, uploaded: 1 });
});
