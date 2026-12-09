export interface FrontendNotificationSource {
  controller: string;
  entity: string;
  label: string;
  actions: Record<string, string>;
  /** Child actions should link to their parent workspace. */
  idParam?: string;
  idFields?: string[];
  sharedOnly?: boolean;
}

// Broadcast workflow handoffs, decisions, assignments and operational events.
// Draft edits and administrative configuration belong in their activity history.
export const FRONTEND_NOTIFICATION_SOURCES: FrontendNotificationSource[] = [
  {
    controller: 'PurchaseOrderController',
    entity: 'purchase_order',
    label: 'Purchase Order',
    actions: { approve: 'approved', cancel: 'cancelled' },
  },
  {
    controller: 'WorkOrdersController',
    entity: 'work_order',
    label: 'Work Order',
    actions: { approve: 'approved', reject: 'rejected' },
  },
  {
    controller: 'DeliveryChallanController',
    entity: 'delivery_challan',
    label: 'Delivery Challan',
    actions: { receive: 'received' },
  },
  {
    controller: 'InventoryController',
    entity: 'inventory',
    label: 'Inventory',
    actions: {
      create: 'received',
      issue: 'issued',
      adjust: 'adjusted',
      transfer: 'transferred',
      returnMaterial: 'returned',
      receiveFromDelivery: 'received from delivery',
    },
  },
  {
    controller: 'MaterialProcurementController',
    entity: 'material_procurement',
    label: 'Material Procurement',
    actions: { submit: 'submitted' },
  },
  {
    controller: 'MaterialEstimateController',
    entity: 'material_estimate',
    label: 'Material Estimate',
    actions: { approve: 'approved', reject: 'rejected' },
  },
  {
    controller: 'MaterialRateSheetController',
    entity: 'material_rate_sheet',
    label: 'Material Rate Sheet',
    actions: { approve: 'approved', reject: 'rejected' },
  },
  {
    controller: 'SampleBoardController',
    entity: 'sample_board',
    label: 'Sample Board',
    actions: { approve: 'approved', reject: 'rejected' },
  },
  {
    controller: 'BoqController',
    entity: 'boq',
    label: 'BOQ',
    idParam: 'id',
    actions: { submitForApproval: 'submitted for approval', approve: 'approved' },
  },
  {
    controller: 'ProjectsController',
    entity: 'project',
    label: 'Project Team',
    idParam: 'id',
    actions: { addTeamMember: 'member added', removeTeamMember: 'member removed' },
  },
  {
    controller: 'TeamController',
    entity: 'team',
    label: 'Team',
    actions: {
      add: 'member added',
      removeMember: 'member removed',
      addTeamMember: 'member added',
      removeTeamMember: 'member removed',
    },
  },
  {
    controller: 'RfiController',
    entity: 'rfi',
    label: 'RFI',
    actions: {
      raise: 'raised',
      reroute: 'rerouted',
      respond: 'answered',
      close: 'closed',
    },
  },
  {
    controller: 'MockupController',
    entity: 'mockup',
    label: 'Mockup',
    actions: { propose: 'proposed', review: 'reviewed' },
  },
  {
    controller: 'SiteVisitController',
    entity: 'visit_assignment',
    label: 'Site Visit Assignment',
    actions: { createAssignment: 'created', deactivateAssignment: 'deactivated' },
  },
  {
    controller: 'SnagController',
    entity: 'snag',
    label: 'Snag',
    actions: { create: 'created' },
  },
  {
    controller: 'DailySiteReportController',
    entity: 'daily_site_report',
    label: 'Daily Site Report',
    actions: { share: 'shared' },
  },
  {
    controller: 'QualityChecklistController',
    entity: 'quality_checklist',
    label: 'Quality Checklist',
    idParam: 'checklistId',
    actions: { completeChecklist: 'completed' },
  },
  {
    controller: 'QcSignOffController',
    entity: 'qc_sign_off',
    label: 'Quality Sign-off',
    actions: { recordSignOff: 'recorded' },
  },
  {
    controller: 'GatesController',
    entity: 'project_gate',
    label: 'Project Gate',
    idParam: 'projectId',
    actions: { clear: 'cleared', reopen: 'reopened' },
  },
  {
    controller: 'CommandCenterController',
    entity: 'project_gate',
    label: 'Project Workflow',
    idParam: 'projectId',
    actions: { completeTask: 'task completed', approveGate: 'gate approved' },
  },
  {
    controller: 'ProgressController',
    entity: 'project_progress',
    label: 'Project Progress',
    idParam: 'projectId',
    actions: { signOff: 'step signed off' },
  },
  {
    controller: 'GateController',
    entity: 'project_gate',
    label: 'Workflow Gate',
    idFields: ['projectId', 'project_id'],
    actions: { logGate: 'recorded' },
  },
  {
    controller: 'NotesController',
    entity: 'note',
    label: 'Shared Note',
    sharedOnly: true,
    actions: { create: 'created' },
  },
];

export function frontendNotificationSource(controller: string, handler: string) {
  return FRONTEND_NOTIFICATION_SOURCES.find(
    (source) => source.controller === controller && Object.hasOwn(source.actions, handler),
  );
}
