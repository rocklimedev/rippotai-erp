import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { canReadProjectDocument } from '@/common/security/project-document-access';

export const buildFileTypes = {
  checklist: {
    name: 'Checklists',
    resource: 'quality-checklists',
    route: '/site-operations/checklists',
    table: 'quality_checklists',
    title: 'checklist_name',
    active: 'r.deleted_at IS NULL',
    finalized: "r.status = 'PASSED'",
  },
  'daily-site-report': {
    name: 'Daily Site Reports',
    resource: 'site-ops-daily-reports',
    route: '/site-operations/daily-reports/:id',
    table: 'daily_site_reports',
    title: "CONCAT('Daily Site Report ', r.report_date)",
    finalized: "r.status = 'SUBMITTED'",
  },
  'snag-list': {
    name: 'Snag Lists',
    resource: 'site-ops-snag-lists',
    route: '/site-operations/snag-lists/:id',
    table: 'snag_lists',
    title: 'title',
    version: 'revision',
    finalized: 'r.item_count > 0 AND r.open_count = 0',
  },
  'material-procurement': {
    name: 'Material Procurement Sheets',
    resource: 'material-procurement',
    route: '/procurement/material-procurement/:id',
    table: 'material_procurements',
    title: 'procurement_no',
    finalized: "r.status = 'PROCURED'",
  },
  'vendor-rate-comparison': {
    name: 'Vendor Rate Comparison Sheets',
    resource: 'vendor-rate-comparisons',
    route: '/procurement/vendors/rate-comparison/:id',
    table: 'vendor_rate_comparisons',
    title: 'title',
    version: 'revision',
  },
  'purchase-order': {
    name: 'Purchase Orders',
    resource: 'purchase-orders',
    route: '/procurement/purchase-orders/:id',
    table: 'purchase_orders',
    title: 'po_number',
    finalized: "r.approved_at IS NOT NULL AND r.status <> 'CANCELLED'",
  },
  'delivery-challan': {
    name: 'Delivery Challans',
    resource: 'delivery-challans',
    route: '/procurement/delivery-challans/:id',
    table: 'delivery_challans',
    title: 'challan_number',
    updated: 'updatedAt',
    finalized: "r.status = 'RECEIVED'",
  },
  'site-inventory': {
    name: 'Site Inventory',
    resource: 'inventory',
    route: '/inventory/site-inventory/all',
    table: 'projects',
    title: "'Site Inventory Register'",
  },
} as const;

export type BuildFileKind = keyof typeof buildFileTypes;

export function isBuildFileKind(kind: string): kind is BuildFileKind {
  return Object.hasOwn(buildFileTypes, kind);
}

export function visibleBuildFolders(actor: CurrentUserPayload) {
  return Object.entries(buildFileTypes).flatMap(([kind, type]) => {
    if (!canReadProjectDocument(actor, type.resource, type.route)) return [];
    if (
      kind === 'snag-list' &&
      !actor.permissions.includes('site-ops-snag-lists:export')
    )
      return [];
    if (
      kind === 'checklist' &&
      !actor.permissions.includes('quality-checklists:export')
    )
      return [];
    return [{ id: `build-${kind}`, name: type.name, folder: 'Build' }];
  });
}

export const projectFileText = (expression: string) =>
  `CONVERT(${expression} USING utf8mb4) COLLATE utf8mb4_unicode_ci`;

export const buildFileQueries = Object.entries(buildFileTypes)
  .map(([kind, type]) => {
    const title =
      type.title.includes('(') || type.title.startsWith("'")
        ? type.title
        : `r.${type.title}`;
    const revision = 'version' in type ? `r.${type.version}` : 'NULL';
    const updated = 'updated' in type ? type.updated : 'updated_at';
    if (kind === 'site-inventory') {
      const id = projectFileText('r.id');
      return `SELECT '${kind}', ${id}, ${id}, ${id}, NULL, ${projectFileText("'Site Inventory Register.xlsx'")},
      ${projectFileText("CONCAT('generated-xlsx:', movement.n, ':', UNIX_TIMESTAMP(movement.updated))")},
      FALSE, NULL, NULL, movement.updated, ${id}, FALSE, TRUE
      FROM projects r JOIN (
        SELECT project_id, COUNT(*) AS n, MAX(updated_at) AS updated
        FROM inventory_transactions GROUP BY project_id
      ) movement ON movement.project_id = r.id WHERE r.deleted_at IS NULL`;
    }
    const reviewType =
      {
        'vendor-rate-comparison': 'vendor-comparison',
        'material-procurement': 'procurement-sheet',
      }[kind] ?? kind;
    const approved = `COALESCE((SELECT a.action = 'approve'${revision === 'NULL' ? '' : ` AND (a.version IS NULL OR a.version = ${revision})`} FROM document_reviews a
    WHERE a.entity_type = '${reviewType}' AND ${projectFileText('a.entity_id')} = ${projectFileText('r.id')}
    ORDER BY a.created_at DESC, a.id DESC LIMIT 1), FALSE)`;
    const finalized = 'finalized' in type ? type.finalized : 'FALSE';
    const id = projectFileText('r.id');
    return `SELECT '${kind}', ${id}, ${id}, ${projectFileText('r.project_id')}, NULL,
    ${projectFileText(`CONCAT(COALESCE(NULLIF(${title}, ''), '${type.name}'), '.xlsx')`)},
    ${projectFileText(`CONCAT('generated-xlsx:', COALESCE(UNIX_TIMESTAMP(r.${updated}), 0), ':', COALESCE(${revision}, 0))`)},
    ${approved}, NULL, ${projectFileText(revision)}, r.${updated}, ${id}, FALSE, (${finalized})
    FROM ${type.table} r ${'active' in type ? `WHERE ${type.active}` : ''}`;
  })
  .join('\nUNION ALL\n');
