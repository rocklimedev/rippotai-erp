import ExcelJS from 'exceljs';
import { Op } from 'sequelize';
import { ProjectPlannerService } from './project-planner.service';
import { WORKBOOK_TEMPLATE } from './planner-workbook-template';
import { projectAccessContext } from '@/common/security/project-access';
import { normalizePlannerProjectMode } from './planner-project-mode';
import {
  PlannerItemStatus,
  ProjectPlannerType,
} from '@/common/enums/project-planner.enum';

describe('unified project planner', () => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const record = (values: any) => ({
    ...values,
    update: jest.fn(async function (this: any, patch: any) {
      Object.assign(this, patch);
      return this;
    }),
    destroy: jest.fn(),
    restore: jest.fn(),
  });
  function service(models: any = {}) {
    return Object.assign(Object.create(ProjectPlannerService.prototype), {
      sequelize: { transaction: (callback: any) => callback(transaction) },
      projectModel: {
        findByPk: jest
          .fn()
          .mockResolvedValue({ id: 'project', name: 'Residence' }),
      },
      ...models,
    }) as ProjectPlannerService;
  }

  it.each([
    ['Design-based', 'BUILD', 'DESIGN'],
    ['Build', 'DESIGN', 'BUILD'],
    ['Residential Interior', 'DESIGN', 'DESIGN'],
    ['Commercial Office', 'BUILD', 'BUILD'],
    ['Hospitality', null, null],
  ])('resolves project type %s and pipeline service %s as %s without deleting rows', async (name, deal, expected) => {
    const items = [{ id: 'design', phase: { module: 'CONSULTANCY' } }, { id: 'build', phase: { module: 'PMC' } }];
    const procurement_items = [{ id: 'vendor' }];
    const pipelineProjectMode = jest.fn().mockResolvedValue(deal);
    const instance = service({
      projectModel: { findByPk: jest.fn().mockResolvedValue({ id: 'project', name: 'Residence', project_type: { name } }) },
      plannerModel: { findAll: jest.fn().mockResolvedValue([{ get: () => ({ type: 'PROJECT', items, procurement_items }) }]) },
      locationModel: { findAll: jest.fn().mockResolvedValue([]) },
      sharedProjectData: { pipelineProjectMode, confirmedPlannerSpaces: jest.fn().mockResolvedValue([]) },
    });
    const result = await instance.getProjectPlannerOverview('project');
    expect(result.project.planner_mode).toBe(expected);
    expect(result.planners[0].items.map(({ id }) => id)).toEqual(expected === 'DESIGN' ? ['design'] : ['design', 'build']);
    expect(result.planners[0].procurement_items).toHaveLength(expected === 'DESIGN' ? 0 : 1);
    expect(items).toHaveLength(2);
    expect(procurement_items).toHaveLength(1);
    if (normalizePlannerProjectMode(name)) expect(pipelineProjectMode).not.toHaveBeenCalled();
  });

  it('syncs only consultancy templates and skips procurement for Design projects', async () => {
    const planner = record({ id: 'planner', project_id: 'project', type: 'PROJECT' });
    const templateModel = { findAll: jest.fn().mockResolvedValue([{ id: 'design-template', phase_id: 'phase', work_name: 'Layout' }]) };
    const procurementItemModel = { findOne: jest.fn(), create: jest.fn() };
    const plannerItemModel = { findAll: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue({ id: 'item' }) };
    const instance = service({
      projectModel: { findByPk: jest.fn().mockResolvedValue({ id: 'project', project_type: { name: 'Design' } }) },
      plannerModel: { findByPk: jest.fn().mockResolvedValue(planner) },
      plannerTaskTemplateModel: templateModel,
      plannerItemModel,
      procurementItemModel,
      locationModel: { findAll: jest.fn().mockResolvedValue([]) },
    });
    (instance as any).ensureWorkbookTemplates = jest.fn();
    instance.getPlannerById = jest.fn().mockResolvedValue(planner);
    await instance.generatePlannerFromTemplate('planner');
    expect(templateModel.findAll.mock.calls[0][0].include[0].where.module[Op.in]).toEqual(['CONSULTANCY']);
    expect(plannerItemModel.create).toHaveBeenCalledTimes(1);
    expect(procurementItemModel.findOne).not.toHaveBeenCalled();
    expect(procurementItemModel.create).not.toHaveBeenCalled();
  });

  it('exports only the design worksheet for Design projects', async () => {
    const instance = service();
    instance.getProjectPlannerOverview = jest.fn().mockResolvedValue({
      project: { name: 'Residence', planner_mode: 'DESIGN' },
      planners: [{ type: 'PROJECT', items: [], procurement_items: [] }],
      locations: [],
    });
    const { buffer } = await instance.exportProjectWorkbook('project');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as any);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(['CONSULTANCY PLANNER']);
  });

  it('consolidates legacy tasks and procurement into one planner, retaining record IDs', async () => {
    const consultancy = record({ id: 'design', type: 'CONSULTANCY' });
    const pmc = record({ id: 'site', type: 'PMC' });
    const vendor = record({ id: 'vendor', type: 'VENDOR_PROCUREMENT' });
    const plannerItemModel = { update: jest.fn() };
    const procurementItemModel = { update: jest.fn() };
    const instance = service({
      plannerModel: {
        findAll: jest.fn().mockResolvedValue([consultancy, pmc, vendor]),
      },
      plannerItemModel,
      procurementItemModel,
    });
    const result = await instance.initializeProjectPlanners('project');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('design');
    expect(result[0].type).toBe(ProjectPlannerType.PROJECT);
    expect(plannerItemModel.update).toHaveBeenCalledWith(
      { planner_id: 'design' },
      expect.objectContaining({
        where: { planner_id: 'site' },
        paranoid: false,
      }),
    );
    expect(procurementItemModel.update).toHaveBeenCalledWith(
      { planner_id: 'design' },
      expect.objectContaining({ where: { planner_id: 'vendor' } }),
    );
    expect(pmc.destroy).toHaveBeenCalled();
    expect(vendor.destroy).toHaveBeenCalled();
  });
  it('inherits brief dates and adds confirmed spaces when initializing', async () => {
    const planner = record({ id: 'planner', type: 'PROJECT' });
    const locationModel = {
      findAll: jest.fn().mockResolvedValue([]),
      bulkCreate: jest.fn(),
    };
    const instance = service({
      plannerModel: { findAll: jest.fn().mockResolvedValue([planner]) },
      locationModel,
      sharedProjectData: {
        confirmedPlannerSpaces: jest.fn().mockResolvedValue([{ name: 'Kitchen' }, { name: 'kitchen' }]),
        prefill: jest.fn().mockResolvedValue({
          documents: {
            'client-brief': {
              desiredStartDate: '2026-10-10',
              targetCompletionDate: '2026-12-10',
            },
            'site-recce': {
              unit_floor_no: '1',
              rooms: [{ room_name: 'Kitchen' }, { room_name: 'kitchen' }],
            },
          },
        }),
      },
    });
    await instance.initializeProjectPlanners('project');
    expect(planner.planned_start_date).toBe('2026-10-10');
    expect(planner.planned_end_date).toBe('2026-12-10');
    expect(locationModel.bulkCreate).toHaveBeenCalledWith(
      [expect.objectContaining({
        name: 'Kitchen',
        type: 'ROOM',
      })],
      { transaction },
    );
  });

  it('autofills missing confirmed spaces without changing existing locations', async () => {
    const project = { id: 'project', name: 'Residence', number_of_floors: 3 };
    const existing = { id: 'existing', name: 'Living room', type: 'ROOM', sort_order: 5 };
    const floors = [{ ...existing, toJSON: () => existing }];
    const locationModel = {
      findAll: jest.fn(async () => [...floors]),
      bulkCreate: jest.fn(async (rows) => {
        rows.forEach((row) => {
          const floor = { ...row, id: row.name };
          floors.push({ ...floor, toJSON: () => floor });
        });
      }),
    };
    const projectModel = { findByPk: jest.fn().mockResolvedValue(project) };
    const instance = service({
      projectModel,
      locationModel,
      sharedProjectData: {
        confirmedPlannerSpaces: jest.fn().mockResolvedValue([{ name: 'living room' }, { name: 'Kitchen' }]),
      },
    });

    const result = await instance.getProjectLocations(project.id);
    expect(result.map(({ name }) => name)).toEqual(['Living room', 'Kitchen']);
    expect(result[0].id).toBe(existing.id);
    expect(projectModel.findByPk).toHaveBeenCalledWith(project.id, { transaction, lock: 'UPDATE' });

    await instance.getProjectLocations(project.id);
    expect(await instance.getProjectLocations(project.id)).toHaveLength(2);
    expect(locationModel.bulkCreate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['FLOOR', null],
    ['AREA', 'parent-floor'],
  ])('deletes a %s without deleting child locations or linked records', async (type, parent_id) => {
    const location = record({ id: 'location', project_id: 'project', type, parent_id });
    const locationModel = { findOne: jest.fn().mockResolvedValue(location), update: jest.fn() };
    const plannerItemModel = { update: jest.fn(), destroy: jest.fn() };
    const procurementItemModel = { update: jest.fn(), destroy: jest.fn() };
    const documentModel = { update: jest.fn(), destroy: jest.fn() };
    const drawingModel = { update: jest.fn(), destroy: jest.fn() };
    const itemLocationModel = { destroy: jest.fn() };
    const instance = service({ locationModel, plannerItemModel, procurementItemModel, documentModel, drawingModel, itemLocationModel });

    expect(await instance.deleteLocation('project', 'location')).toMatchObject({ success: true });
    expect(locationModel.findOne).toHaveBeenCalledWith({ where: { id: 'location', project_id: 'project' }, transaction, lock: 'UPDATE' });
    expect(locationModel.update).toHaveBeenCalledWith({ parent_id }, { where: { project_id: 'project', parent_id: 'location' }, transaction });
    for (const model of [plannerItemModel, procurementItemModel]) {
      expect(model.update).toHaveBeenCalledWith({ floor_id: null }, { where: { floor_id: 'location' }, paranoid: false, transaction });
      expect(model.destroy).not.toHaveBeenCalled();
    }
    for (const model of [documentModel, drawingModel]) {
      expect(model.update).toHaveBeenCalledWith({ floorId: null }, { where: { projectId: 'project', floorId: 'location' }, transaction });
      expect(model.destroy).not.toHaveBeenCalled();
    }
    expect(itemLocationModel.destroy).toHaveBeenCalledWith({ where: { location_id: 'location' }, transaction });
    expect(location.destroy).toHaveBeenCalledWith({ transaction });
  });

  it('rejects missing or cross-project locations before changing any records', async () => {
    const locationModel = { findOne: jest.fn().mockResolvedValue(null), update: jest.fn() };
    const instance = service({ locationModel });
    await expect(instance.deleteLocation('project', 'other-location')).rejects.toThrow('Project location not found');
    expect(locationModel.update).not.toHaveBeenCalled();
    await projectAccessContext.run({ projectIds: ['project'], clientIds: [] }, async () => {
      await expect(instance.deleteLocation('project', 'location')).rejects.toThrow('You do not have access to this project');
    });
    expect(locationModel.findOne).toHaveBeenCalledTimes(1);
  });

  it('does not recreate a deliberately deleted space from confirmed brief data', async () => {
    const deleted = { id: 'removed', name: 'Kitchen', type: 'AREA', sort_order: 1 };
    const locationModel = {
      findAll: jest.fn(async (options) => options.paranoid === false ? [deleted] : []),
      bulkCreate: jest.fn(),
    };
    const instance = service({
      locationModel,
      sharedProjectData: { confirmedPlannerSpaces: jest.fn().mockResolvedValue([{ name: 'Kitchen' }]) },
    });
    expect(await instance.getProjectLocations('project')).toEqual([]);
    expect(locationModel.bulkCreate).not.toHaveBeenCalled();
  });

  it('syncs an edited template row without duplicating it or resetting progress', async () => {
    const planner = record({
      id: 'planner',
      project_id: 'project',
      type: 'PROJECT',
    });
    const edited = {
      id: 'task',
      phase_id: 'phase',
      task_template_id: 'template',
      work_name: 'Edited layout',
      progress_pct: 100,
    };
    const instance = service({
      plannerModel: { findByPk: jest.fn().mockResolvedValue(planner) },
      plannerTaskTemplateModel: {
        findAll: jest.fn().mockResolvedValue([
          {
            id: 'template',
            phase_id: 'phase',
            work_name: 'Original layout',
            applies_to_locations: true,
          },
        ]),
      },
      plannerItemModel: {
        findAll: jest.fn().mockResolvedValue([edited]),
        create: jest.fn(),
      },
      locationModel: {
        findAll: jest.fn().mockResolvedValue([{ id: 'new-room' }]),
      },
      itemLocationModel: { bulkCreate: jest.fn(), findOrCreate: jest.fn() },
      procurementItemModel: {
        findOne: jest.fn().mockResolvedValue(record({})),
        create: jest.fn(),
      },
    });
    (instance as any).ensureWorkbookTemplates = jest.fn();
    instance.getPlannerById = jest.fn().mockResolvedValue(planner);
    const result = await instance.generatePlannerFromTemplate('planner');
    expect(result.created_items).toBe(0);
    expect((instance as any).plannerItemModel.create).not.toHaveBeenCalled();
    expect(edited.progress_pct).toBe(100);
    expect(
      (instance as any).procurementItemModel.create,
    ).not.toHaveBeenCalled();
  });

  it('exports all four sheets with floor/room headers, all default rows and typed dates', async () => {
    const items = WORKBOOK_TEMPLATE.tasks.map((row, i) => ({
      ...row,
      id: `task-${i}`,
      phase_id: `${row.module}:${row.phase}`,
      phase: { title: row.phase, module: row.module, sort_order: 0 },
      locations: [
        { location_id: 'room', status: PlannerItemStatus.COMPLETED },
        { location_id: 'floor', status: PlannerItemStatus.IN_PROGRESS },
      ],
    }));
    const procurement = WORKBOOK_TEMPLATE.procurement.map((row, i) => ({
      ...row,
      id: `vendor-${i}`,
      purchase_date: i === 0 ? '2026-09-03' : null,
    }));
    const instance = service();
    instance.getProjectPlannerOverview = jest.fn().mockResolvedValue({
      project: { name: 'Residence' },
      planners: [{ items, procurement_items: procurement }],
      locations: [
        {
          id: 'floor',
          name: 'Stilt',
          type: 'FLOOR',
          children: [{ id: 'room', name: 'Kitchen' }],
        },
      ],
    });
    const { buffer: data } = await instance.exportProjectWorkbook('project');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(data as any);
    // Sheets, titles and headings of PROJECT PLANNER TEMPLATE.xlsx.
    expect(workbook.worksheets.map((s) => s.name)).toEqual([
      'EXECUTION PLANNER',
      'CONSULTANCY PLANNER',
      'PROCUREMENT PLANNER',
      'PROCUREMENT SCHEDULE',
    ]);
    const exec = workbook.getWorksheet('EXECUTION PLANNER')!;
    expect(exec.getCell('A1').value).toBe('PROJECT TIMELINE');
    expect(exec.getCell('B2').value).toBe('Residence');
    expect(exec.getCell('D4').value).toBe('Activity');
    expect(exec.getCell('O4').value).toBe('Location Status');
    expect(exec.getCell('A5').value).toBe('A');
    expect(exec.getCell('A6').value).toBe(1);
    expect((exec.getCell('G6').value as any).formula).toBe(
      'IF(OR(E6="",F6=""),"",F6+E6-1)',
    );
    expect(exec.getCell('O6').value as string).toContain('Kitchen: Done');
    // Every PMC task is written once under its phase section; rows end there.
    const pmcCount = items.filter((i) => i.module === 'PMC').length;
    let numbered = 0;
    let r = 5;
    for (; exec.getCell(r, 1).value !== null; r++)
      if (typeof exec.getCell(r, 1).value === 'number') numbered++;
    expect(numbered).toBe(pmcCount);
    expect(exec.getCell(r, 4).value).toBeNull();
    const drawings = workbook.getWorksheet('CONSULTANCY PLANNER')!;
    expect(drawings.getCell('A1').value).toBe('DRAWING LIST');
    expect(drawings.getCell('B4').value).toBe('Drawing Title');
    const schedule = workbook.getWorksheet('PROCUREMENT SCHEDULE')!;
    expect(schedule.getCell('A1').value).toBe('MATERIAL PROCUREMENT LIST');
    const materials = procurement.filter((p) => p.item_type !== 'LABOUR');
    const first = materials.findIndex((p) => p.purchase_date);
    if (first >= 0)
      expect(schedule.getCell(6 + first, 4).value).toBeInstanceOf(Date);
    expect(schedule.getCell(6, 2).value).toBe(materials[0].category_name);
    expect(
      workbook.getWorksheet('PROCUREMENT PLANNER')!.getCell('A1').value,
    ).toBe('TENDER TRACKER');
  });
});
