# CRM, projects and planning

1. **Capture the opportunity.** The CRM pipeline tracks leads and deals. The [CRM routes](../../rippotai-erp-frontend/src/router/routes/crm.routes.jsx) and [leads module](../../backend/src/modules/leads) are the entry points for tracing pipeline operations.
2. **Set up the project.** In Project Setup, define the job, client and team. Project-linked facts such as rooms, floors and site measurements can be reused by later documents. The [shared document data guide](../documents/shared-document-data.md) explains where facts are written and reflected.
3. **Plan delivery.** Project Planner holds the work plan and its schedule. Follow the [planner workspace](../../rippotai-erp-frontend/src/pages/projects/ProjectPlannerWorkspace.jsx) and [unified planner guide](UNIFIED_PROJECT_PLANNER.md) for the data model and editing flow. The [2026-12-03 migration](../../backend/migrations/20261203_project_planner_floors.sql) adds floor support.
4. **Track progress.** Project stages and gates turn workflow requirements into project-level progress. Command Center displays aggregated status and supporting evidence. See the [gate engine](GATE_ENGINE.md) and the [evidence source map](../command-center/COMMAND_CENTER_EVIDENCE_SOURCES.md).
5. **Reuse structure.** The [project templates module](../../backend/src/modules/project-templates) and [schema migration](../../backend/migrations/20261201_project_templates.sql) are the entry points for reusable project configuration and include the project file manager implementation.

When changing project setup or shared facts, start with creation and edits in the project workspace, reopen linked documents, and check how saved revisions display. Test a member with project access and one whose project access is restricted.
