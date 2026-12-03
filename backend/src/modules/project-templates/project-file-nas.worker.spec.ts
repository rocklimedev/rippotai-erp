import { readFile } from 'node:fs/promises';
import type { Writable } from 'node:stream';
import type { Sequelize } from 'sequelize-typescript';
import { ProjectFileNasWorker } from './project-file-nas.worker';
import type { ProjectFile } from './project-files';

jest.mock('puppeteer', () => ({}));

describe('Approved project file NAS worker', () => {
  const file: ProjectFile = {
    id: 'revision',
    sourceId: 'revision',
    projectId: 'project',
    projectName: 'Café & Studio (Phase 1)',
    typeName: 'Proposed Layout',
    targetType: 'DRAWING',
    typeId: 'layout',
    kind: 'drawing',
    name: 'Layout.pdf',
    storageFilename: 'layout.pdf',
    approved: 1,
    folderCode: 'PRE_PROPOSED_LAYOUT',
    phaseCode: '03_PRE_DESIGN',
    state: null,
  };
  const query = jest.fn();
  const cdn = {
    streamFile: jest.fn(async (_key: string, output: Writable) => {
      output.end('approved drawing');
    }),
  };
  const nas = {
    enabled: () => true,
    archiveProjectFile: jest.fn(async (_path: string[], localFile: string) => {
      expect(await readFile(localFile, 'utf8')).toBe('approved drawing');
    }),
  };
  const previous = { ...process.env };
  let worker: ProjectFileNasWorker;

  beforeEach(() => {
    query.mockReset();
    jest.clearAllMocks();
    process.env.NAS_PROJECT_FILES_ENABLED = 'true';
    process.env.NAS_PROJECT_FILES_WORKER_ENABLED = 'true';
    process.env.NAS_PROJECT_FILES_PATH = '/RIPPTOAI_INOS';
    worker = new ProjectFileNasWorker(
      { query } as unknown as Sequelize,
      cdn as never,
      nas as never,
      {} as never,
      {} as never,
      {} as never,
    );
  });

  afterEach(async () => {
    await worker.onModuleDestroy();
    process.env = { ...previous };
  });

  it('stages an approved drawing and marks it uploaded after NAS publication', async () => {
    query
      .mockResolvedValueOnce([file])
      .mockResolvedValueOnce([undefined, 0])
      .mockResolvedValueOnce([undefined, 1])
      .mockResolvedValueOnce([file])
      .mockResolvedValue([]);
    worker.onModuleInit();
    await worker['run'];
    expect(nas.archiveProjectFile).toHaveBeenCalledWith(
      [
        'Café & Studio (Phase 1)',
        'Design',
        'Pre Design',
        'Proposed Layout',
        expect.stringMatching(/Layout\.pdf$/),
      ],
      expect.any(String),
    );
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('SET state = :state'),
      {
        replacements: { key: expect.any(String), state: 'uploaded' },
      },
    );
  });

  it('retries a failed NAS upload without reporting it as uploaded', async () => {
    query
      .mockResolvedValueOnce([file])
      .mockResolvedValueOnce([undefined, 0])
      .mockResolvedValueOnce([undefined, 1])
      .mockResolvedValueOnce([file])
      .mockResolvedValue([]);
    nas.archiveProjectFile.mockRejectedValueOnce(
      new Error('Share unavailable'),
    );
    worker.onModuleInit();
    await worker['run'];
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('SET state = :state'),
      {
        replacements: { key: expect.any(String), state: 'retry' },
      },
    );
  });
});
