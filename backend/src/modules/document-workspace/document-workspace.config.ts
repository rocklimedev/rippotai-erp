import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { ModelStatic } from 'sequelize';
import { DeliveryChallan } from '@/modules/material-procurement/models/delivery-challan.model';
import { DeliveryChallanItem } from '@/modules/material-procurement/models/delivery-challan-item.model';
import { PurchaseOrder } from '@/modules/material-procurement/models/purchase-order.model';
import { PurchaseOrderItem } from '@/modules/material-procurement/models/purchase-order-item.model';
import { WorkOrder } from '@/modules/material-procurement/models/work-order.model';
import { WorkOrderItem } from '@/modules/material-procurement/models/work-order-item.model';
import { ProcurementQuotation } from '@/modules/procurement-quotations/models/procurement-quotation.model';
import { ProcurementQuotationItem } from '@/modules/procurement-quotations/models/procurement-quotation-item.model';

export type WorkspaceDocType =
  | 'quotation'
  | 'purchase-order'
  | 'work-order'
  | 'delivery-challan';

export type WorkspaceAction = 'submit' | 'approve' | 'return';

export interface WorkspaceStep {
  /** Statuses from which this step may run. */
  from: string[];
  /** Status the document moves to. */
  to: string;
  /** RBAC permission key required to run the step. */
  permission: string;
  /** Record the approver and approval time in the document's approval columns. */
  stamp?: boolean;
}

export interface LineColumn {
  header: string;
  field: string;
  numeric?: boolean;
}

export interface DocWorkspaceConfig {
  key: WorkspaceDocType;
  label: string;
  /** RBAC resource, e.g. `purchase-orders`. Read/update permissions derive from it. */
  resource: string;
  model: ModelStatic<any>;
  numberField: string;
  /** Header total column; null when the document carries no total. */
  totalField: string | null;
  items: {
    model: ModelStatic<any>;
    foreignKey: string;
    orderBy: string;
  };
  /** Columns that record who approved the document and when. */
  approvalColumns?: { by: string; at: string };
  /** Column that records the last editor, for documents that track it. */
  updatedByColumn?: string;
  steps: Partial<Record<WorkspaceAction, WorkspaceStep>>;
  lineColumns: LineColumn[];
}

export const DOCUMENT_WORKSPACES: Record<WorkspaceDocType, DocWorkspaceConfig> = {
  'purchase-order': {
    key: 'purchase-order',
    label: 'Purchase Order',
    resource: 'purchase-orders',
    model: PurchaseOrder,
    numberField: 'po_number',
    totalField: 'total_amount',
    items: { model: PurchaseOrderItem, foreignKey: 'purchase_order_id', orderBy: 'line_number' },
    approvalColumns: { by: 'approved_by', at: 'approved_at' },
    steps: {
      submit: { from: ['DRAFT'], to: 'PENDING_APPROVAL', permission: 'purchase-orders:update' },
      approve: { from: ['PENDING_APPROVAL'], to: 'APPROVED', permission: 'purchase-orders:approve', stamp: true },
      return: { from: ['PENDING_APPROVAL'], to: 'DRAFT', permission: 'purchase-orders:approve' },
    },
    lineColumns: [
      { header: '#', field: 'line_number', numeric: true },
      { header: 'Description', field: 'description' },
      { header: 'Unit', field: 'unit' },
      { header: 'Quantity', field: 'ordered_quantity', numeric: true },
      { header: 'Rate', field: 'rate', numeric: true },
      { header: 'Amount', field: 'amount', numeric: true },
    ],
  },
  'work-order': {
    key: 'work-order',
    label: 'Work Order',
    resource: 'work-orders',
    model: WorkOrder,
    numberField: 'wo_id',
    totalField: 'total_amount',
    items: { model: WorkOrderItem, foreignKey: 'work_order_id', orderBy: 'sort_order' },
    updatedByColumn: 'updated_by',
    steps: {
      submit: { from: ['DRAFT'], to: 'PENDING_APPROVAL', permission: 'work-orders:update' },
      approve: { from: ['PENDING_APPROVAL'], to: 'APPROVED', permission: 'work-orders:approve' },
      return: { from: ['PENDING_APPROVAL'], to: 'DRAFT', permission: 'work-orders:reject' },
    },
    lineColumns: [
      { header: '#', field: 'sort_order', numeric: true },
      { header: 'Description', field: 'description' },
      { header: 'Quantity', field: 'quantity', numeric: true },
      { header: 'Rate', field: 'rate', numeric: true },
      { header: 'Amount', field: 'amount', numeric: true },
    ],
  },
  'delivery-challan': {
    key: 'delivery-challan',
    label: 'Delivery Challan',
    resource: 'delivery-challans',
    model: DeliveryChallan,
    numberField: 'challan_number',
    totalField: null,
    items: { model: DeliveryChallanItem, foreignKey: 'delivery_challan_id', orderBy: 'line_number' },
    // A challan has no approval chain: dispatching it moves it in transit.
    steps: {
      submit: { from: ['DRAFT'], to: 'IN_TRANSIT', permission: 'delivery-challans:update' },
    },
    lineColumns: [
      { header: '#', field: 'line_number', numeric: true },
      { header: 'Description', field: 'description' },
      { header: 'Quantity', field: 'quantity', numeric: true },
      { header: 'Accepted', field: 'accepted_quantity', numeric: true },
      { header: 'Rejected', field: 'rejected_quantity', numeric: true },
    ],
  },
  quotation: {
    key: 'quotation',
    label: 'Quotation',
    resource: 'procurement-quotations',
    model: ProcurementQuotation,
    numberField: 'quotation_number',
    totalField: 'total_amount',
    items: { model: ProcurementQuotationItem, foreignKey: 'quotation_id', orderBy: 'sort_order' },
    approvalColumns: { by: 'approved_by', at: 'approved_at' },
    steps: {
      submit: { from: ['DRAFT'], to: 'SUBMITTED', permission: 'procurement-quotations:update' },
      approve: { from: ['SUBMITTED'], to: 'APPROVED', permission: 'procurement-quotations:update', stamp: true },
      return: { from: ['SUBMITTED'], to: 'DRAFT', permission: 'procurement-quotations:update' },
    },
    lineColumns: [
      { header: '#', field: 'sort_order', numeric: true },
      { header: 'Category', field: 'category_name' },
      { header: 'Item', field: 'item_name' },
      { header: 'Unit', field: 'unit' },
      { header: 'Quantity', field: 'quantity', numeric: true },
      { header: 'Rate', field: 'rate', numeric: true },
      { header: 'Amount', field: 'amount', numeric: true },
    ],
  },
};

export const WORKSPACE_DOC_TYPES = Object.keys(DOCUMENT_WORKSPACES) as WorkspaceDocType[];

export function getWorkspaceConfig(key: string): DocWorkspaceConfig {
  const cfg = DOCUMENT_WORKSPACES[key as WorkspaceDocType];
  if (!cfg) throw new NotFoundException(`Unknown document type "${key}"`);
  return cfg;
}

const PAST_TENSE: Record<WorkspaceAction, string> = {
  submit: 'submitted',
  approve: 'approved',
  return: 'returned',
};

/**
 * Pure transition rule: returns the status a document moves to, or throws
 * when the workflow has no such step or the document is in the wrong state.
 */
export function resolveTransition(
  cfg: DocWorkspaceConfig,
  action: WorkspaceAction,
  from: string,
): string {
  const step = cfg.steps[action];
  if (!step) {
    throw new BadRequestException(`A ${cfg.label} cannot be ${PAST_TENSE[action]}`);
  }
  if (!step.from.includes(from)) {
    throw new BadRequestException(
      `A ${cfg.label} in ${from} cannot be ${PAST_TENSE[action]}`,
    );
  }
  return step.to;
}

export function permissionFor(cfg: DocWorkspaceConfig, action: WorkspaceAction): string {
  return cfg.steps[action]?.permission ?? `${cfg.resource}:update`;
}
