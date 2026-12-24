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
    archiveReady: 1,
    revision: 'V0',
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
  const recces = { export: jest.fn(async () => ({ bytes: Buffer.from('approved drawing') })) };
  const quotations = { export: jest.fn(async () => ({ bytes: Buffer.from('approved drawing') })) };
  const payments = { export: jest.fn(async () => ({ bytes: Buffer.from('approved drawing') })) };
  let worker: ProjectFileNasWorker;

  beforeEach(() => {
    query.mockReset();
    jest.clearAllMocks();
    process.env.NAS_PROJECT_FILES_ENABLED = 'true';
    process.env.NAS_PROJECT_FILES_WORKER_ENABLED = 'true';
    process.env.NODE_ENV = 'development';
    process.env.NAS_PROJECT_FILES_PATH = '/ROCKLIME_DEV';
    worker = new ProjectFileNasWorker(
      { query } as unknown as Sequelize,
      cdn as never,
      nas as never,
      {} as never,
      {} as never,
      {} as never,
      recces as never,
      payments as never,
      quotations as never,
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

  it.each([
    ['quotation', 'Quotation.pdf', quotations],
    ['recce', 'Site Recce.pdf', recces],
    ['payment', 'Payment Schedule.pdf', payments],
  ] as const)('generates an approved %s PDF before publishing it to NAS', async (kind, name, pdf) => {
    const generated = { ...file, kind, name, revision: '2', storageFilename: 'generated-pdf' };
    query
      .mockResolvedValueOnce([generated])
      .mockResolvedValueOnce([undefined, 1])
      .mockResolvedValueOnce([generated])
      .mockResolvedValue([]);
    worker.onModuleInit();
    await worker['run'];

    expect(pdf.export).toHaveBeenCalledWith(generated.id, ...(kind === 'quotation' ? [2] : []), expect.objectContaining({ roleName: 'SUPERADMIN' }));
    expect(cdn.streamFile).not.toHaveBeenCalled();
    expect(nas.archiveProjectFile).toHaveBeenCalledWith(
      expect.arrayContaining([expect.stringMatching(/\.pdf$/)]), expect.any(String),
    );
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('SET state = :state'), {
      replacements: { key: expect.any(String), state: 'uploaded' },
    });
  });

  it('writes a follow-up revision to the same folder using its own NAS filename', async () => {
    const next = { ...file, id: 'next', sourceId: 'next', revision: 'V1', storageFilename: 'next.pdf', approved: 0 };
    query.mockResolvedValueOnce([file, next]);
    for (const revision of [file, next]) {
      query.mockResolvedValueOnce([undefined, 0]).mockResolvedValueOnce([undefined, 1])
        .mockResolvedValueOnce([revision]).mockResolvedValueOnce([]);
    }
    worker.onModuleInit();
    await worker['run'];
    const [[previousPath], [nextPath]] = nas.archiveProjectFile.mock.calls;
    expect(previousPath.slice(0, -1)).toEqual(nextPath.slice(0, -1));
    expect(previousPath.at(-1)).toMatch(/^V0-File-/);
    expect(nextPath.at(-1)).toMatch(/^V1-File-/);
  });
});
