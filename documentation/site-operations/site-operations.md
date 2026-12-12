# Site operations

Site Operations ties field work to the project. The [site operations routes](../../rippotai-erp-frontend/src/router/routes/site-operations.routes.jsx) and [backend module](../../backend/src/modules/site-operations) are the starting points for finding a workflow and its data owner.

## From site survey to closeout

The recce records the existing conditions before design and execution. A visit allocation puts people against a scheduled activity. During execution, the daily report records progress on site, while Admin DPR supports its own reporting and document workflow. The team can revisit each record against the project that generated it.

Quality checks use a reusable checklist to evaluate work against a defined set of items. Snags record issues that need follow-up, giving the team a list to revisit before handover. Inventory movements record materials entering, leaving or moving within the project’s stock. Review the field records and attachments in that project context when preparing handover.

| Workflow | How it was implemented |
| --- | --- |
| Site reconnaissance | Site Recce collects survey details that can be reused as project facts. The template structure and room measurements evolved in the [recce template migration](../../backend/migrations/20260930_site_recce_template.sql) and [measurement migration](../../backend/migrations/20261027_site_recce_room_measurement_precision.sql). |
| Site visits | Allocations link visit scheduling and people. Calendar assignment is part of the workflow. See [visit allocations](visit-event-allocations.md) and [calendar assignment](../../backend/migrations/20261111_visit_assignment_calendar.sql). |
| Progress reporting | Daily Site Reports and Admin DPR represent field and administrative reporting workflows. See [daily report identifiers](daily-report-uuid.md) and [Admin DPR records](admin-dpr-records.md). |
| Quality and closing work | Quality checklists are template-driven. Snag lists track items that need resolution. See [quality checklist architecture](QUALITY-CHECK-ARCHITECT.md), [snag lists](snag-list-documents.md) and the [handover page](../../rippotai-erp-frontend/src/pages/projects/ProjectHandover.jsx). |
| Inventory | Track project inventory and movement with normalized units and manual references where applicable. See [inventory](inventory.md) and [movement reference migration](../../backend/migrations/20261030_audit_inventory_reference_manual.sql). |

For a field workflow change, create the record from its normal project context, save and reopen it, and check calendar links, attachments and PDF or Excel output where applicable. For report changes, check existing UUID-linked records as well as newly created ones.
