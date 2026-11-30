import { Injectable, NotFoundException } from '@nestjs/common';
import { Workbook } from 'exceljs';
import type { Attributes, Model, ModelStatic, WhereOptions } from 'sequelize';
import { projectDownloadName } from '@/common/download-name';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { canReadProjectDocument } from '@/common/security/project-document-access';
import { PROJECT_FINANCIAL_VALUES_PERMISSION } from '@/common/security/project-financial-values';
import { BoqExportService } from '../boqs/boq-export.service';
import { Boq } from '../boqs/models/boq.model';
import { BudgetGuide } from '../budget-guide/models/budget-guide.model';
import { ProcurementQuotationPdfService } from '../procurement-quotations/procurement-quotation-pdf.service';
import { ProcurementQuotation } from '../procurement-quotations/models/procurement-quotation.model';
import { ProcurementQuotationItem } from '../procurement-quotations/models/procurement-quotation-item.model';
import { MaterialProcurement } from '../material-procurement/models/material-procurement.model';
import { MaterialProcurementItem } from '../material-procurement/models/material-procurement-item.model';
import { VendorRateComparison } from '../material-procurement/models/vendor-rate-comparison.model';
import { PurchaseOrder } from '../material-procurement/models/purchase-order.model';
import { PurchaseOrderItem } from '../material-procurement/models/purchase-order-item.model';
import { WorkOrder } from '../material-procurement/models/work-order.model';
import { WorkOrderItem } from '../material-procurement/models/work-order-item.model';
import { DeliveryChallan } from '../material-procurement/models/delivery-challan.model';
import { DeliveryChallanItem } from '../material-procurement/models/delivery-challan-item.model';
import { InventoryTransaction } from '../material-procurement/models/inventory-transaction.model';
import { QualityChecklist } from '../site-operations/models/quality-checklist.model';
import { QualityChecklistItem } from '../site-operations/models/quality-checklist-item.model';
import { ArchitectSiteVisit } from '../site-operations/models/architect-site-visit.model';
import { DailySiteReport } from '../site-operations/models/daily-site-report.model';
import { SnagList } from '../site-operations/models/snag-list.model';
import { AdminDprDocument } from '../site-operations/models/admin-dpr-document.model';
import { VisitStageService } from '../site-operations/visit-stage.service';
import { QcSignOffService } from '../site-operations/qc-sign-off.service';
import type { Project } from '../projects/models/projects.model';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
type Format = 'pdf' | 'xlsx';
type Row = Record<string, unknown>;
type File = {
  id: string;
  name: string;
  folder: 'Build';
  mime: string;
  generate: () => Promise<{ bytes: Buffer; filename?: string }>;
};

function records<T extends Model>(
  model: ModelStatic<T>,
  key: string,
  fields: string[],
) {
  return async (value: string): Promise<Row[]> => {
    const where = { [key]: value } as WhereOptions<Attributes<T>>;
    const rows = await model.findAll({ where, attributes: fields });
    return rows.map((row) => row.get({ plain: true }));
  };
}

async function workbook(
  sheets: { name: string; fields: string[]; rows: Row[] }[],
) {
  const book = new Workbook();
  for (const { name, fields, rows } of sheets) {
    const sheet = book.addWorksheet(name, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.columns = fields.map((key) => ({
      key,
      header: key
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replaceAll('_', ' ')
        .replace(/^./, (c) => c.toUpperCase()),
      width: Math.max(18, key.length + 3),
    }));
    sheet.getRow(1).font = { bold: true };
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: fields.length },
    };
    for (const row of rows) {
      sheet.addRow(
        fields.map((field) => {
          const value = row[field];
          if (value == null) return null;
          if (
            typeof value === 'number' ||
            typeof value === 'boolean' ||
            value instanceof Date
          )
            return value;
          return String(value).slice(0, 32767);
        }),
      );
    }
  }
  return { bytes: Buffer.from(await book.xlsx.writeBuffer()) };
}

const sources = [
  {
    key: 'budget-guide',
    title: 'Budget Guide',
    resource: 'budget-guides',
    path: '/ledger/budget-guides/all',
    detail: '/ledger/budget-guides',
    codes: ['BUDGET_GUIDE'],
    label: 'title',
    rows: records(BudgetGuide, 'project_id', [
      'id',
      'title',
      'revision',
      'project_type',
      'location',
      'area_unit',
      'built_up_area',
      'issue_date',
      'status',
      'introduction',
    ]),
    fields: [
      'title',
      'revision',
      'project_type',
      'location',
      'area_unit',
      'built_up_area',
      'issue_date',
      'status',
      'introduction',
    ],
  },
  {
    key: 'procurement',
    title: 'Procurement Sheet',
    resource: 'material-procurement',
    path: '/procurement/material-procurement/list',
    detail: '/procurement/material-procurement',
    codes: ['MAT_MATERIAL_REQUIREMENT'],
    label: 'procurementNo',
    rows: records(MaterialProcurement, 'projectId', [
      'id',
      'procurementNo',
      'status',
      'remarks',
    ]),
    fields: ['procurementNo', 'status', 'remarks'],
    items: records(MaterialProcurementItem, 'procurementId', [
      'serialNo',
      'sheetName',
      'materialId',
      'brand',
      'area',
      'location',
      'totalArea',
      'quantity',
    ]),
    itemFields: [
      'serialNo',
      'sheetName',
      'materialId',
      'brand',
      'area',
      'location',
      'totalArea',
      'quantity',
    ],
  },
  {
    key: 'purchase-order',
    title: 'Purchase Order',
    resource: 'purchase-orders',
    path: '/procurement/purchase-orders',
    detail: '/procurement/purchase-orders',
    codes: ['MAT_PURCHASE_ORDERS'],
    label: 'po_number',
    rows: records(PurchaseOrder, 'project_id', [
      'id',
      'po_number',
      'po_date',
      'target_delivery_date',
      'agency_name',
      'status',
      'notes',
    ]),
    fields: [
      'po_number',
      'po_date',
      'target_delivery_date',
      'agency_name',
      'status',
      'notes',
    ],
    items: records(PurchaseOrderItem, 'purchase_order_id', [
      'line_number',
      'description',
      'specification',
      'brand',
      'unit',
      'ordered_quantity',
      'received_quantity',
      'pending_quantity',
    ]),
    itemFields: [
      'line_number',
      'description',
      'specification',
      'brand',
      'unit',
      'ordered_quantity',
      'received_quantity',
      'pending_quantity',
    ],
  },
  {
    key: 'work-order',
    title: 'Work Order',
    resource: 'work-orders',
    path: '/procurement/work-order/all',
    detail: '/procurement/work-order',
    codes: ['MAT_WORK_ORDERS'],
    label: 'wo_id',
    rows: records(WorkOrder, 'project_id', [
      'id',
      'wo_id',
      'work_order_date',
      'target_completion_date',
      'contractor_company_name',
      'status',
    ]),
    fields: [
      'wo_id',
      'work_order_date',
      'target_completion_date',
      'contractor_company_name',
      'status',
    ],
    items: records(WorkOrderItem, 'work_order_id', [
      'sort_order',
      'item_type',
      'description',
      'quantity',
      'remarks',
    ]),
    itemFields: [
      'sort_order',
      'item_type',
      'description',
      'quantity',
      'remarks',
    ],
  },
  {
    key: 'challan',
    title: 'Delivery Challan',
    resource: 'delivery-challans',
    path: '/procurement/delivery-challans',
    detail: '/procurement/delivery-challans',
    codes: ['MAT_DELIVERY_CHALLANS'],
    label: 'challan_number',
    rows: records(DeliveryChallan, 'project_id', [
      'id',
      'challan_number',
      'challan_date',
      'status',
      'general_remarks',
      'discrepancy_notes',
    ]),
    fields: [
      'challan_number',
      'challan_date',
      'status',
      'general_remarks',
      'discrepancy_notes',
    ],
    items: records(DeliveryChallanItem, 'delivery_challan_id', [
      'line_number',
      'description',
      'quantity',
      'accepted_quantity',
      'damaged_quantity',
      'rejected_quantity',
      'condition_status',
      'remarks',
    ]),
    itemFields: [
      'line_number',
      'description',
      'quantity',
      'accepted_quantity',
      'damaged_quantity',
      'rejected_quantity',
      'condition_status',
      'remarks',
    ],
  },
  {
    key: 'checklist',
    title: 'Quality Checklist',
    resource: 'quality-checklists',
    exportPermission: 'quality-checklists:export',
    path: '/site-operations/checklists',
    codes: ['EXEC_QC_CHECKLIST_TEMPLATE'],
    label: 'checklist_name',
    rows: records(QualityChecklist, 'project_id', [
      'id',
      'checklist_name',
      'work_head',
      'status',
      'completion_percentage',
      'description',
    ]),
    fields: [
      'checklist_name',
      'work_head',
      'status',
      'completion_percentage',
      'description',
    ],
    items: records(QualityChecklistItem, 'checklist_id', [
      'serial_number',
      'checkpoint_name',
      'checkpoint_description',
      'phase',
      'status',
      'remarks',
    ]),
    itemFields: [
      'serial_number',
      'checkpoint_name',
      'checkpoint_description',
      'phase',
      'status',
      'remarks',
    ],
  },
  {
    key: 'daily-report',
    title: 'Daily Site Report',
    resource: 'site-ops-daily-reports',
    path: '/site-operations/daily-reports',
    detail: '/site-operations/daily-reports',
    codes: ['EXEC_DAILY_PROGRESS_REPORT'],
    label: 'reportDate',
    rows: records(DailySiteReport, 'projectId', [
      'id',
      'reportDate',
      'status',
      'siteCondition',
      'weatherCondition',
      'reportedBy',
      'workCompleted',
      'issues',
      'nextDayPlan',
    ]),
    fields: [
      'reportDate',
      'status',
      'siteCondition',
      'weatherCondition',
      'reportedBy',
      'workCompleted',
      'issues',
      'nextDayPlan',
    ],
  },
];

@Injectable()
export class BuildTemplatesService {
  constructor(
    private readonly boq: BoqExportService,
    private readonly quotation: ProcurementQuotationPdfService,
    private readonly visits: VisitStageService,
    private readonly qc: QcSignOffService,
  ) {}

  async entries(
    project: Project,
    actor: CurrentUserPayload,
    visibleTypes: (codes: string[]) => boolean,
  ): Promise<File[]> {
    const id = project.id;
    const allowed = (permission?: string) =>
      !permission || actor.permissions.includes(permission);
    const read = (
      resource: string,
      path: string,
      detail?: string,
      record?: string,
    ) =>
      canReadProjectDocument(
        actor,
        resource,
        ...[path, detail && record ? detail + '/' + record : null].filter(
          (s): s is string => !!s,
        ),
      );
    const file = (
      key: string,
      record: string,
      title: string,
      label: unknown,
      format: Format,
      generate: File['generate'],
    ): File => ({
      id: [key, record, format].join('-'),
      name: projectDownloadName({
        project: project.name,
        document: label == null ? title : `${title} ${String(label)}`,
        source: 'export.' + format,
      }),
      folder: 'Build',
      mime: format === 'pdf' ? 'application/pdf' : XLSX,
      generate,
    });
    const rowsFor = <T extends Model>(
      model: ModelStatic<T>,
      key: string,
      fields: string[],
    ) => records(model, key, fields)(id);
    const itemGroups = sources.map(async (source) => {
      if (
        !visibleTypes(source.codes) ||
        !allowed(source.exportPermission) ||
        !allowed(source.resource + ':read')
      )
        return [];
      return (await source.rows(id)).flatMap((row) => {
        const record = String(row.id);
        if (!read(source.resource, source.path, source.detail, record))
          return [];
        return [
          file(
            source.key,
            record,
            source.title,
            row[source.label],
            'xlsx',
            async () => {
              const sheets = [
                { name: 'Record', fields: source.fields, rows: [{ ...row }] },
              ];
              if (source.items && source.itemFields) {
                sheets.push({
                  name: 'Items',
                  fields: source.itemFields,
                  rows: await source.items(record),
                });
              }
              return workbook(sheets);
            },
          ),
        ];
      });
    });

    return (
      await Promise.all([
        ...itemGroups,
        (async () => {
          if (
            !allowed('boq:read') ||
            !allowed('boq:export') ||
            !visibleTypes(['PLAN_STANDARD_BOQ', 'VENDOR_BOQ', 'EXEC_FINAL_BOQ'])
          )
            return [];
          const rows = await rowsFor(Boq, 'project_id', [
            'id',
            'boq_number',
            'title',
          ]);
          return rows.flatMap((row) => {
            const record = String(row.id);
            if (!read('boq', '/ledger/boq/all', '/ledger/boq', record))
              return [];
            return [
              file(
                'boq',
                record,
                'BOQ',
                row.boq_number ?? row.title,
                'xlsx',
                async () => {
                  const result = await this.boq.toExcel(record);
                  return { bytes: result.buffer, filename: result.filename };
                },
              ),
              file(
                'boq',
                record,
                'BOQ',
                row.boq_number ?? row.title,
                'pdf',
                async () => {
                  const result = await this.boq.toPdf(record, 'internal');
                  return { bytes: result.buffer, filename: result.filename };
                },
              ),
            ];
          });
        })(),
        (async () => {
          if (
            !allowed('procurement-quotations:read') ||
            !visibleTypes(['MAT_VENDOR_QUOTATION'])
          )
            return [];
          const showPrices = allowed(PROJECT_FINANCIAL_VALUES_PERMISSION);
          const fields = [
            'quotation_number',
            'quotation_date',
            'valid_until',
            'status',
            'vendor_name',
          ];
          if (showPrices) fields.push('subtotal', 'tax_amount', 'total_amount');
          const rows = await rowsFor(ProcurementQuotation, 'project_id', [
            'id',
            ...fields,
          ]);
          return rows.flatMap((row) => {
            const record = String(row.id);
            if (
              !read(
                'procurement-quotations',
                '/procurement/quotations',
                '/procurement/quotations',
                record,
              )
            )
              return [];
            return [
              file(
                'quotation',
                record,
                'Quotation',
                row.quotation_number,
                'pdf',
                () => this.quotation.export(record, undefined, actor),
              ),
              file(
                'quotation',
                record,
                'Quotation',
                row.quotation_number,
                'xlsx',
                async () => {
                  const itemFields = [
                    'sort_order',
                    'category_name',
                    'item_name',
                    'description',
                    'unit',
                    'quantity',
                  ];
                  if (showPrices)
                    itemFields.push(
                      'rate',
                      'amount',
                      'tax_percent',
                      'tax_amount',
                    );
                  const items = await records(
                    ProcurementQuotationItem,
                    'quotation_id',
                    itemFields,
                  )(record);
                  return workbook([
                    { name: 'Quotation', fields, rows: [row] },
                    { name: 'Items', fields: itemFields, rows: items },
                  ]);
                },
              ),
            ];
          });
        })(),
        (async () => {
          if (
            !allowed('vendor-rate-comparisons:read') ||
            !visibleTypes(['MAT_MATERIAL_RATES_SHEET'])
          )
            return [];
          const rows = await rowsFor(VendorRateComparison, 'project_id', [
            'id',
            'title',
            'revision',
            'notes',
          ]);
          return rows.flatMap((row) => {
            const record = String(row.id);
            if (
              !read(
                'vendor-rate-comparisons',
                '/procurement/vendors/rate-comparison',
                '/procurement/vendors/rate-comparison',
                record,
              )
            )
              return [];
            return [
              file(
                'comparison',
                record,
                'Vendor Comparison',
                row.title,
                'xlsx',
                async () => {
                  const saved = await VendorRateComparison.findOne({
                    where: { id: record, project_id: id },
                    attributes: ['snapshot'],
                  });
                  if (!saved)
                    throw new NotFoundException(
                      'Vendor comparison not available',
                    );
                  const trades = saved.snapshot?.trades;
                  const items = (Array.isArray(trades) ? trades : []).flatMap(
                    (trade) =>
                      (Array.isArray(trade.vendors)
                        ? trade.vendors
                        : []
                      ).flatMap((vendor) =>
                        (Array.isArray(vendor.items) ? vendor.items : []).map(
                          (item) => ({
                            trade: trade.name,
                            vendor: vendor.name,
                            description: item.description,
                            quantity: item.quantity ?? item.qty,
                            rate: item.rate,
                            amount: item.amount,
                          }),
                        ),
                      ),
                  );
                  return workbook([
                    {
                      name: 'Comparison',
                      fields: ['title', 'revision', 'notes'],
                      rows: [row],
                    },
                    {
                      name: 'Vendor Items',
                      fields: [
                        'trade',
                        'vendor',
                        'description',
                        'quantity',
                        'rate',
                        'amount',
                      ],
                      rows: items,
                    },
                  ]);
                },
              ),
            ];
          });
        })(),
        (async () => {
          if (
            !read('inventory', '/inventory/site-inventory/all') ||
            !visibleTypes(['MAT_SITE_INVENTORY_REGISTER'])
          )
            return [];
          const fields = [
            'transaction_date',
            'material_id',
            'unit_code',
            'transaction_type',
            'quantity',
            'direction',
            'storage_location',
            'remarks',
          ];
          if (
            !(await InventoryTransaction.count({ where: { project_id: id } }))
          )
            return [];
          return [
            file(
              'inventory',
              id,
              'Site Inventory Register',
              null,
              'xlsx',
              async () =>
                workbook([
                  {
                    name: 'Transactions',
                    fields,
                    rows: await rowsFor(
                      InventoryTransaction,
                      'project_id',
                      fields,
                    ),
                  },
                ]),
            ),
          ];
        })(),
        (async () => {
          if (
            !read('site-ops-visits', '/site-operations/visit-assignments') ||
            !allowed('architect-visit-stages:read') ||
            !visibleTypes(['EXEC_ARCHITECT_SITE_VISIT_SCHEDULE'])
          )
            return [];
          if (!(await ArchitectSiteVisit.count({ where: { project_id: id } })))
            return [];
          return [
            file(
              'visit-schedule',
              id,
              'Architect Site Visit Schedule',
              null,
              'xlsx',
              async () => ({
                bytes: (await this.visits.exportSchedule(id)).buffer,
              }),
            ),
          ];
        })(),
        (async () => {
          if (
            !read('quality-checklists', '/site-operations/checklists') ||
            !allowed('site-ops-qc:read') ||
            !visibleTypes(['EXEC_QC_CHECKLIST_TEMPLATE'])
          )
            return [];
          if (!(await QualityChecklist.count({ where: { project_id: id } })))
            return [];
          return [
            file(
              'execution-checklist',
              id,
              'Execution Checklist',
              null,
              'xlsx',
              async () => ({
                bytes: (await this.qc.exportExecutionChecklist(id)).buffer,
              }),
            ),
          ];
        })(),
        (async () => {
          if (
            !allowed('site-ops-snag-lists:read') ||
            !allowed('site-ops-snag-lists:export') ||
            !visibleTypes(['HANDOVER_SNAG_LIST'])
          )
            return [];
          const rows = await rowsFor(SnagList, 'project_id', [
            'id',
            'title',
            'revision',
          ]);
          return rows.flatMap((row) => {
            const record = String(row.id);
            if (
              !read(
                'site-ops-snag-lists',
                '/site-operations/snag-lists',
                '/site-operations/snag-lists',
                record,
              )
            )
              return [];
            return [
              file('snag', record, 'Snag List', row.title, 'xlsx', async () => {
                const saved = await SnagList.findOne({
                  where: { id: record, project_id: id },
                  attributes: ['excel_data'],
                });
                if (!saved?.excel_data)
                  throw new NotFoundException('Snag workbook not available');
                return { bytes: saved.excel_data };
              }),
            ];
          });
        })(),
        (async () => {
          if (
            !allowed('dpr-admin-documents:read') ||
            !allowed('dpr-admin-documents:export') ||
            !read('dpr-admin-reports', '/site-operations/admin-dpr') ||
            !visibleTypes(['EXEC_DAILY_PROGRESS_REPORT'])
          )
            return [];
          const rows = await rowsFor(AdminDprDocument, 'project_id', [
            'id',
            'filename',
            'project_ids',
          ]);
          return rows
            .filter(
              (row) =>
                Array.isArray(row.project_ids) &&
                row.project_ids.every((projectId) => projectId === id),
            )
            .map((row) =>
              file(
                'admin-dpr',
                String(row.id),
                'Admin DPR',
                String(row.filename).replace(/\.xlsx$/i, ''),
                'xlsx',
                async () => {
                  const saved = await AdminDprDocument.findOne({
                    where: { id: String(row.id), project_id: id },
                    attributes: ['excel_data', 'project_ids'],
                  });
                  if (
                    !saved?.excel_data ||
                    !Array.isArray(saved.project_ids) ||
                    saved.project_ids.some((projectId) => projectId !== id)
                  ) {
                    throw new NotFoundException('DPR workbook not available');
                  }
                  return { bytes: saved.excel_data };
                },
              ),
            );
        })(),
      ])
    ).flat();
  }
}
