import { validateSync } from 'class-validator';
import { AuthService } from './auth.service';
import { ShortcutsDto, ShortcutProjectDto } from './dto/shortcuts.dto';

function setup() {
  const query = jest.fn();
  const transaction = (fn: (tx: object) => unknown) => fn({});
  const service = new AuthService(
    { sequelize: { query, transaction } } as never,
    null as never,
    null as never,
    null as never,
  );
  return { service, query };
}

it('loads only the signed-in account and handles nullable or text JSON', async () => {
  const { service, query } = setup();
  query.mockResolvedValueOnce([{ ids: null, project: null }]);
  expect(await service.shortcuts('a')).toEqual({
    ids: [],
    project: null,
    history: {},
  });
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining('WHERE id = $1'),
    expect.objectContaining({ bind: ['a'] }),
  );
  query.mockResolvedValueOnce([
    { ids: '["current-project"]', project: '{"id":"1","label":"Site"}' },
  ]);
  expect(await service.shortcuts('b')).toEqual({
    history: {},
    ids: ['current-project'],
    project: { id: '1', label: 'Site' },
  });
});

it('updates project and shortcut order independently for the owner', async () => {
  const { service, query } = setup();
  const ids = ['/projects/pipeline', 'current-project'];
  await service.saveShortcuts('a', { ids });
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining('SET sidebar_shortcuts = $1 WHERE id = $2'),
    { bind: [JSON.stringify(ids), 'a'] },
  );
  const project = { id: '12', label: 'Site' };
  await service.saveShortcutProject('b', project);
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining('SET shortcut_project = $1 WHERE id = $2'),
    { bind: [JSON.stringify(project), 'b'] },
  );
});

it('supports clearing shortcuts and rejects duplicate or external targets', () => {
  const errors = (ids: string[]) =>
    validateSync(Object.assign(new ShortcutsDto(), { ids }));
  expect(errors([])).toHaveLength(0);
  expect(errors(['current-project', '/projects/pipeline'])).toHaveLength(0);
  for (const ids of [
    ['/a', '/a'],
    ['//example.org'],
    ['https://example.org'],
  ]) {
    expect(errors(ids).length).toBeGreaterThan(0);
  }
  expect(
    validateSync(
      Object.assign(new ShortcutProjectDto(), {
        id: '../settings',
        label: 'Site',
      }),
    ).length,
  ).toBeGreaterThan(0);
});

it('keeps independent document and drawing links and skips repeat visits for previous page', async () => {
  const { service, query } = setup();
  const document = { to: '/ledger/boq/123', label: 'Budget' };
  const drawing = { to: '/design-studio/321', label: 'Plan' };
  query.mockResolvedValueOnce([
    { history: JSON.stringify({ page: document, document }) },
  ]);
  const history = await service.saveShortcutVisit('a', {
    kind: 'drawing',
    ...drawing,
  });
  expect(history).toEqual({
    page: drawing,
    previous: document,
    document,
    drawing,
  });
  query.mockResolvedValueOnce([{ history }]);
  expect(
    (await service.saveShortcutVisit('a', { kind: 'drawing', ...drawing }))
      .previous,
  ).toEqual(document);
});
