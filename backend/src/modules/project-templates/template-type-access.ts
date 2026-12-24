import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import {
  canReadProjectDocument,
  uploadedDocumentRoute,
} from '@/common/security/project-document-access';
import type { DocumentType } from '../documents/models/document-type.model';

type Source = {
  resource: string;
  path: string;
  permissions?: string[];
};

const boq: Source = {
  resource: 'boq',
  path: '/ledger/boq/all',
  permissions: ['boq:export'],
};

const sources = new Map<string, Source[]>(
  Object.entries({
    BRIEF_CLIENT_BRIEF: [
      { resource: 'project-briefs', path: '/crm/brief/all' },
    ],
    RECCE_SITE_RECCE: [{ resource: 'site-recces', path: '/crm/recce/all' }],
    BRIEF_SCOPE_OF_WORK: [
      { resource: 'scope-of-work', path: '/crm/scope-of-work/all' },
    ],
    BUDGET_GUIDE: [
      { resource: 'budget-guides', path: '/ledger/budget-guides/all' },
    ],
    PLAN_STANDARD_BOQ: [boq],
    VENDOR_BOQ: [boq],
    EXEC_FINAL_BOQ: [boq],
    MAT_MATERIAL_REQUIREMENT: [
      {
        resource: 'material-procurement',
        path: '/procurement/material-procurement/list',
      },
    ],
    MAT_PURCHASE_ORDERS: [
      { resource: 'purchase-orders', path: '/procurement/purchase-orders' },
    ],
    MAT_WORK_ORDERS: [
      { resource: 'work-orders', path: '/procurement/work-order/all' },
    ],
    MAT_DELIVERY_CHALLANS: [
      { resource: 'delivery-challans', path: '/procurement/delivery-challans' },
    ],
    VENDOR_QUOTATION: [
      { resource: 'procurement-quotations', path: '/procurement/quotations' },
    ],
    MAT_MATERIAL_QUOTATION: [
      { resource: 'procurement-quotations', path: '/procurement/quotations' },
    ],
    MAT_VENDOR_QUOTATION: [
      { resource: 'procurement-quotations', path: '/procurement/quotations' },
    ],
    MAT_MATERIAL_RATES_SHEET: [
      {
        resource: 'vendor-rate-comparisons',
        path: '/procurement/vendors/rate-comparison',
      },
    ],
    MAT_SITE_INVENTORY_REGISTER: [
      { resource: 'inventory', path: '/inventory/site-inventory/all' },
    ],
    EXEC_ARCHITECT_SITE_VISIT_SCHEDULE: [
      {
        resource: 'site-ops-visits',
        path: '/site-operations/visit-assignments',
        permissions: ['architect-visit-stages:read'],
      },
    ],
    EXEC_QC_CHECKLIST_TEMPLATE: [
      {
        resource: 'quality-checklists',
        path: '/site-operations/checklists',
        permissions: ['quality-checklists:export'],
      },
      {
        resource: 'quality-checklists',
        path: '/site-operations/checklists',
        permissions: ['site-ops-qc:read'],
      },
    ],
    EXEC_DAILY_PROGRESS_REPORT: [
      {
        resource: 'site-ops-daily-reports',
        path: '/site-operations/daily-reports',
      },
      {
        resource: 'dpr-admin-reports',
        path: '/site-operations/admin-dpr',
        permissions: ['dpr-admin-documents:read', 'dpr-admin-documents:export'],
      },
    ],
    HANDOVER_SNAG_LIST: [
      {
        resource: 'site-ops-snag-lists',
        path: '/site-operations/snag-lists',
        permissions: ['site-ops-snag-lists:export'],
      },
    ],
    PLAN_PAYMENT_SCHEDULE: [
      { resource: 'payment-schedules', path: '/ledger/payment-schedule/all' },
    ],
    PLAN_EXECUTION_PLAN: [
      { resource: 'plan-of-actions', path: '/crm/plan-of-action/all' },
    ],
  }),
);

export function canReadTemplateType(
  actor: CurrentUserPayload,
  type: Pick<DocumentType, 'code' | 'phaseCode' | 'targetType'>,
): boolean {
  const nativeSources = sources.get(type.code);
  if (nativeSources) {
    return nativeSources.some(
      ({ resource, path, permissions }) =>
        canReadProjectDocument(actor, resource, path) &&
        (permissions?.every((permission) =>
          actor.permissions.includes(permission),
        ) ??
          true),
    );
  }

  const drawing = type.targetType === 'DRAWING';
  const path =
    uploadedDocumentRoute(type.code, type.phaseCode, drawing) ??
    (drawing ? '/design-studio/:id' : '/projects/documents/:id');
  return canReadProjectDocument(
    actor,
    drawing ? 'drawings' : 'documents',
    path,
  );
}
