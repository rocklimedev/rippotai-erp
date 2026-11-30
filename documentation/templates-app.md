# Templates app — downloads for ERP-built documents

## Purpose

Templates is a download-only app for completed or saved project documents built in the ERP's dedicated UI modules. A user opens Templates, selects a project or document type, and downloads the PDF for an eligible record directly. For example, a user can download a project's saved Scope of Work without opening its CRM workspace. Creation, editing, approval, and version management happen in the originating module.

Design includes the saved Client Brief, Site Recce, and Scope of Work PDFs. Build includes BOQ and Quotation PDFs and Excel files, plus Excel workbooks for Budget Guides, Procurement Sheets, Vendor Comparisons, Purchase Orders, Work Orders, Delivery Challans, Site Inventory, Quality and Execution Checklists, Architect Site Visit Schedules, Daily Site Reports, Snag Lists, and single-project saved Admin DPRs. Where the source has a backend exporter, Templates uses it. Other Build workbooks contain selected saved fields and available line items.

The Projects sidebar opens the download-only Templates catalog. Each visible project contains **Design** and **Build** folders. The catalog lists stored documents, the latest drawing revisions with a file, and the three supported generated PDFs. Each file row uses the filename served by its download endpoint.

Signed-in internal users who can open Templates see all active projects. Listing and downloading a file require the corresponding document, drawing, or authoring module read permission, an available source route, and document type access. Downloads resolve the selected item against the current catalog for that project.

## How document types map to saved records

The ERP has a document type catalog, a UI sequence for routing users to the authoring modules, and native records owned by those modules. A catalog entry identifies a document type. The native record supplies the saved project data for the file. Templates should resolve the type to its native source, find eligible records within the user's project scope, and list those records as downloadable items.

The [document type data](../db/inos_schema_2026-10-29.sql), [native evidence mapping](../backend/src/modules/gates/conditions/native-evidence.service.ts), and [frontend document sequence](../rippotai-erp-frontend/src/config/documentSequence.js) establish the first three mappings. Use the document type code as the registry key and resolve the environment's actual type ID from the catalog. Use the page sequence key for UI integration. The gate evidence mapping helps locate the source and describes workflow evidence rules. Export eligibility needs its own explicit policy.

| ERP document type | Type code and UI sequence key | Native source and read permission | Current PDF |
| --- | --- | --- | --- |
| Client Brief | `BRIEF_CLIENT_BRIEF`, `client-brief` | `ProjectBrief` in `project_briefs`. `GET /project-briefs/:id` uses `project-briefs:read`. | [ProjectBriefView](../rippotai-erp-frontend/src/pages/brief/ProjectBriefView.jsx) passes the saved brief to [ClientBriefDocument](../rippotai-erp-frontend/src/components/brief-document/ClientBriefDocument.jsx). Check whether the export may include budget amounts or derived budget bands, client data, and attachment names or media. |
| Site Recce | `RECCE_SITE_RECCE`, `site-recce` | `SiteRecce` in `site_recces`. `GET /site-recces/:id` uses `site-recces:read`. | [SiteRekiView](../rippotai-erp-frontend/src/pages/site-recce/SiteRekiView.jsx) builds the report in the view. Extract the layout and its data mapping for reuse. Resolve authorized plans, room photos, and markings from the selected record. |
| Scope of Work | `BRIEF_SCOPE_OF_WORK`, `scope-of-work` | `ScopeOfWork` in `scope_of_work`. `GET /scope-of-work/by-id/:id` uses `scope-of-work:read`. | [ScopeOfWorkView](../rippotai-erp-frontend/src/pages/scope-of-work/ScopeOfWorkView.jsx) builds the pages from the saved scope and also fetches the project's latest Client Brief. It loads project people separately. Extract the layout and define which Brief and people fields may be included. |

For the rest of the ERP-built documents, use the UI sequence and the [backend prefill sequence](../backend/src/modules/documents/document-prefill.ts) to identify candidates such as Payment Schedule, Plan of Action, Project Planners, Procurement Sheet, BOQ, Purchase Order, Work Order, Delivery Challan, Checklist, Site Inventory, and Daily Site Report. For each candidate, verify its catalog code, source model and record ID, export format, renderer, dependency fields, statuses, and authorization before enabling it. The prefill sequence can identify data sources. It does not establish download support. Multiple type codes can point to the same module, so each export needs an explicit mapping and output definition.

## Download flow

1. **List.** Templates requests a paginated list filtered by authorized project and document type. Each row shows the type, project, saved record name, and status or version where available. The single row action is **Download**. Available filters and counts reflect only authorized records.
2. **Resolve.** The server resolves the displayed item to a supported document type and an exact native record ID. The project comes from the record. The server checks that the record still exists and meets export rules.
3. **Authorize.** The server evaluates app access, effective document type access, source read permission, project scope, and record visibility. It applies the same policy to the catalog and the download and repeats the check on every download. It resolves related records and media under their own access rules.
4. **Render.** The three modules already export browser-rendered PDFs through the shared [print helper](../rippotai-erp-frontend/src/components/print-document/download.js), which captures the layout with html2canvas and builds the PDF with jsPDF. Reuse the shared React layout for each type in Templates. The server supplies a projection for that specific PDF with only the fields and asset references the user can export. Templates mounts the layout off-screen, waits for required images and fonts, and saves the PDF without navigating to the workspace.
5. **Handle state.** If a record is unavailable or authorization changed, show a download error and refresh the catalog. If a required field or asset cannot be loaded, report the export failure. Optional redacted sections should render consistently with the source's approved export rules.

A proposed `GET /templates/items` serves the list. A proposed `GET /templates/items/:id/export-data` authorizes the selected record and supplies the render projection. Use private, non-cacheable responses for export data. The backend can audit issuance of the render payload. The browser performs the save. If server-issued PDF bytes are required, run the shared layouts in a controlled renderer behind an authenticated download route.

## Access and document integrity

- **Apply both kinds of permission.** The [global permission guard](../backend/src/common/guards/permissions.guard.ts) checks a route's feature key. [Document type access](../backend/src/common/security/document-type-access.ts) checks restrictions keyed by type ID. The export service should resolve the catalog type ID and apply its effective read rule alongside the native module permission. Access to Templates grants entry to the catalog.
- **Verify access to the exact project record.** The native read controllers reviewed expose feature read permissions, and their signatures alone do not establish project membership enforcement. Verify the end-to-end rules in [Brief](../backend/src/modules/brief/brief.controller.ts), [Recce](../backend/src/modules/reki/reki.controller.ts), and [Scope of Work](../backend/src/modules/scope-of-work/scope-of-work.controller.ts). Establish explicit server-side scope for both listing and exporting. Verify any direct record and asset routes reused by the export.
- **Authorize dependent content.** Scope of Work's existing view queries the latest Client Brief, so selecting an old Scope of Work could otherwise export values from a newer Brief. Define which fields belong to the saved Scope of Work and use those values first. If the export needs Brief-derived or project-people fields, apply their visibility rules and define whether to use a pinned source version or currently authorized values. For repeatable historical exports, use saved or pinned values. Verify financial visibility for Client Brief and access to media for Site Recce. A related record being on the same project does not by itself grant access to its fields.
- **Define eligible statuses and versions.** Confirm per type whether staff may export drafts, signed-off records, accepted records, or historical versions. Resolve an exact record/version at download time and honor deletion and supersession rules. Keep deleted or otherwise inaccessible records out of results and avoid confirming their existence through direct requests.

## Acceptance checks

- Download each of the three PDFs from Templates using a saved project record. Compare the content, page breaks, branding, photos, and filename against the authorized output in its source module.
- Test access with a permitted role and project, a role denied by the document type rule, a role missing the source read permission, and a user scoped to another project. Check list results, counts, direct export requests, and related assets. Repeat after a grant is revoked.
- Test a Scope of Work where the current Client Brief has changed and where the user may read the Scope of Work but lacks access to Brief-derived fields. Verify the agreed version and field behavior. Check Client Brief financial visibility and Site Recce media access.
- Verify the agreed rules for drafts, deleted records, and old versions. Verify a type can be enabled through its mapping and renderer once its policy and output are confirmed.

## Feasibility

The initial three exports are feasible because each module persists structured records and already renders a PDF. The implementation work is to map each document type to its module-owned records, reuse its PDF layout outside the workspace, and enforce effective access to the record and everything rendered into it. This assessment is based on repository code and schema data. Runtime role assignments, deployed storage, and the acceptance checks remain to be verified before rollout.

## Backend export migration inventory

This inventory follows file-generation calls in the React app and compares them with export routes in the NestJS backend. A browser saving a file returned by an API is already using server-side delivery. Check each format and entry point independently because a module can have both browser and backend exports.

### Browser-generated outputs

| Module or document | Format produced in browser | Source and migration work |
| --- | --- | --- |
| Client Brief | PDF, migrated to backend | [ProjectBriefView](../rippotai-erp-frontend/src/pages/brief/ProjectBriefView.jsx) now calls the backend download route for the selected saved version. |
| Site Recce | PDF, migrated to backend | [SiteRekiView](../rippotai-erp-frontend/src/pages/site-recce/SiteRekiView.jsx) previews and downloads the PDF generated by the [backend HTML template](../backend/src/modules/reki/document/recce-html.ts). |
| Scope of Work | PDF, migrated to backend | [ScopeOfWorkView](../rippotai-erp-frontend/src/pages/scope-of-work/ScopeOfWorkView.jsx) previews and downloads the PDF generated by the [backend HTML template](../backend/src/modules/scope-of-work/document/scope-html.ts). |
| Plan of Action | PDF, migrated to backend | [Plan of Action view](../rippotai-erp-frontend/src/pages/plan-of-action/PlanOfActionView.jsx) previews and downloads the PDF from the [backend HTML template](../backend/src/modules/plan-of-action/document/poa-html.ts). |
| Payment Schedule | PDF, migrated to backend | [Payment schedule view](../rippotai-erp-frontend/src/pages/payment-schedule/paymentSchedulePage.jsx) previews and downloads the PDF from the [backend HTML template](../backend/src/modules/payments/document/payment-html.ts). |
| Budget Estimate | PDF | [BudgetEstimatesView](../rippotai-erp-frontend/src/pages/budget-estimate/BudgetEstimatesView.jsx). Check pricing, totals, and terms. |
| Budget Guide | PDF | [BudgetGuidePreview](../rippotai-erp-frontend/src/pages/budget-guide/BudgetGuidePreview.jsx). Reproduce the guide layout and its pricing visibility. |
| Business Proposal | PDF | [Proposal Builder](../rippotai-erp-frontend/src/pages/documents/ProposalBuilder.jsx) and [proposal view](../rippotai-erp-frontend/src/pages/business-proposal/BusinessProposalView.jsx) use the deck PDF helper. Decide which builder inputs must be saved before export. |
| Project Planner, Design, Build and Procurement | PDF | [Planner workspace](../rippotai-erp-frontend/src/pages/projects/ProjectPlannerWorkspace.jsx) and [Planner Exports tab](../rippotai-erp-frontend/src/components/projects/PlannerExportsTab.jsx). Preserve the selected planner view. Excel already has a backend export. |
| Client Consent Form | PDF | [Project Templates panel](../rippotai-erp-frontend/src/components/project-templates/ProjectTemplatesPanel.jsx) and [Consent Form list](../rippotai-erp-frontend/src/pages/doc-lists/ConsentFormList.jsx). Define whether project defaults suffice or entered values must first be saved. |
| Material Palette | PDF | [MaterialPaletteButton](../rippotai-erp-frontend/src/components/material-palette/MaterialPaletteButton.jsx). Rebuild from authorized project requirements and images. |
| Procurement Quotation | PDF (backend), XLSX | [QuotationView](../rippotai-erp-frontend/src/pages/procurement-quotations/QuotationView.jsx) previews and downloads the selected revision from the [backend HTML template](../backend/src/modules/procurement-quotations/document/quotation-html.ts). |
| BOQ and BOQ library template | PDF | [BOQ workspace](../rippotai-erp-frontend/src/pages/boq/BoqWorkspace.jsx) and [preview](../rippotai-erp-frontend/src/pages/boq/BoqPreview.jsx) have browser exports. Standard BOQ also has backend PDF and Excel endpoints. Check variant parity and approval attachment output before switching callers. [BOQ Template Editor](../rippotai-erp-frontend/src/pages/boq/BoqTemplateEditor.jsx) has a separate template PDF flow. |
| BOQ Vendor Rate Comparison and Vendor Estimate | XLSX | [BoqVendorRateComparison](../rippotai-erp-frontend/src/pages/boq/BoqVendorRateComparison.jsx) builds the comparison workbook and selected-vendor workbook. Preserve the vendor and trade selection, with server-side pricing checks. |
| Material Procurement Sheet | XLSX | [MaterialProcurementSheetView](../rippotai-erp-frontend/src/pages/materials/MaterialProcurementSheetView.jsx). Port the branded workbook and confirm which selections affect it. |
| Purchase Order | PDF | [PurchaseOrderView](../rippotai-erp-frontend/src/pages/materials/PurchaseOrderView.jsx). Resolve saved order, pricing, and terms. |
| Work Order | PDF | [WorkOrderView](../rippotai-erp-frontend/src/pages/materials/WorkOrderView.jsx). Preserve the saved order and layout. |
| Delivery Challan | PDF | [DeliveryChallanView](../rippotai-erp-frontend/src/pages/materials/DeliveryChallanView.jsx). Reuse the renderer across both download buttons. |
| Daily Site Report | PDF and XLSX | [DailyReportDetail](../rippotai-erp-frontend/src/pages/site-ops/daily-reports/DailyReportDetail.jsx) creates both formats locally. Admin DPR exports are a separate backend path. |
| Quality Checklist | PDF and XLSX | [ChecklistPrint](../rippotai-erp-frontend/src/components/site-ops/ChecklistPrint.jsx) and [QualityChecksPage](../rippotai-erp-frontend/src/pages/site-ops/QualityChecksPage.jsx) cover checklist PDFs and Quality Checks workbooks. Preserve the blank, filled, and project export differences. Execution Checklist XLSX already has a backend path. |
| Site Inventory Register | XLSX | [ProjectInventoryRegisterPage](../rippotai-erp-frontend/src/pages/materials/ProjectInventoryRegisterPage.jsx) builds a branded workbook with multiple sheets. Preserve sheet contents and export filters. |

### Existing backend paths and code to verify

- [BOQ exports](../backend/src/modules/boqs/boq-export.service.ts) already use Puppeteer for PDF. [BOQ export routes](../backend/src/modules/boqs/boq.controller.ts) expose PDF and XLSX. Assess reuse of the renderer setup and export infrastructure before introducing another worker.
- [Planner XLSX](../backend/src/modules/projects/project-planner.controller.ts), [Execution Checklist XLSX](../backend/src/modules/site-operations/qc.controller.ts), [Architect Visit Schedule XLSX](../backend/src/modules/site-operations/visit-stage.controller.ts), [Admin DPR workbook downloads](../backend/src/modules/site-operations/admin-dpr-document.controller.ts), [Snag List XLSX](../backend/src/modules/site-operations/snag-list.controller.ts), and [Crucial Work exports](../backend/src/modules/tasks/task.controller.ts) already have backend paths. Review authorization and catalog eligibility when integrating them.
- [Uploaded document versions](../backend/src/modules/documents/document.controller.ts) and [drawing revisions and dockets](../backend/src/modules/documents/drawing.controller.ts) use backend delivery. Integrate them only if included in the Templates catalog.
- Browser export implementations also exist in [SiteVisitDetailPage](../rippotai-erp-frontend/src/pages/site-ops/SiteVisitDetailPage.jsx), [QuotationDetail](../rippotai-erp-frontend/src/pages/quotations/QuotationDetail.jsx), and [QuotationCompare](../rippotai-erp-frontend/src/pages/quotations/QuotationCompare.jsx). No route caller was found in the frontend search. Confirm reachability before budgeting migration. The [estimate workbook helper](../rippotai-erp-frontend/src/components/estimate-documents/estimateExcel.js) also had no caller found.
- This is a source inventory. Verify deployed routes, role configurations, and the catalog mapping for each later release with a representative role and project.

### Recommended migration order

1. **Pilot** Client Brief PDF, then Site Recce and Scope of Work. Establish the authenticated download path, shared rendering contract, media resolution, and PDF comparison checks. Keep saving and editing in the current modules.
2. **Move straightforward saved-record PDFs** for Budget Estimate, Budget Guide, Purchase Order, Work Order, and Delivery Challan. Reuse the same backend path from the source views and Templates. Confirm which records and versions users are allowed to export.
3. **Handle output variants and interactive inputs** for BOQ, Procurement Quotations, Project Planners, Business Proposal, Consent Form, Material Palette, Daily Site Report, and Quality Checklist. Reuse existing server formats where they match. Explicitly define how draft inputs, report filters, variants, and dependencies reach the renderer.
4. **Port remaining workbook generation** for Material Procurement Sheet, Vendor Rate Comparison and Vendor Estimate, and Site Inventory Register. Move workbook creation to the backend and compare sheets, formulas, totals, formats, and visibility with the current output before switching the UI.

### Backend PDF migration status

The Client Brief view previews and downloads the same PDF through `GET /project-briefs/:id/download`. The backend builds HTML from the saved record in `backend/src/modules/brief/document` and prints it with Chromium. Nest packages the template and the shared Word PDF styles and assets. The route uses existing Client Brief read access, checks the catalog's document type restriction, and applies financial redaction before rendering. It uses the native Brief read scope. Project-level access rules for a future Templates catalog still need to be established.

The renderer can embed images retrieved from private Brief storage. Other image references are marked unavailable in the export, and their text can still appear.

Site Recce previews and downloads the same PDF through `GET /site-recces/:id/download`. The endpoint uses the native Site Recce read scope and checks the catalog's Site Recce document type restriction. The backend builds the HTML in `backend/src/modules/reki/document`. The renderer embeds layouts, room photos, and markings from private Recce storage. Missing or unsupported images are marked unavailable.

Scope of Work previews and downloads the same PDF through `GET /scope-of-work/by-id/:id/download`. The endpoint checks the native Scope of Work read permission and the catalog's document type restriction. The backend builds HTML from the selected saved scope in `backend/src/modules/scope-of-work/document`. As in the existing view, Brief-derived sections use the project's latest Client Brief. The export includes these fields only when the user can read Client Brief and its document type. Cover assignees are resolved only with project read permission. Historical Scope of Work PDFs can change when the latest Brief or project team changes.

Payment Schedule previews and downloads the same PDF through GET /payment-schedules/:id/download. It uses the existing Payment Schedule read permission and the saved terms snapshot when available.

Plan of Action previews and downloads the same PDF through GET /plan-of-actions/:id/download. It uses the existing Plan of Action read permission, with client and cover team lookups following their existing read permissions.

Procurement Quotation renders the compact commerce layout as HTML for preview and PDF for download. Both endpoints accept the saved revision through the version parameter and apply Quotation read access and project financial visibility.

Nest packages the HTML templates and assets in the backend build. The Docker image supplies Chromium. For local development, set `PUPPETEER_EXECUTABLE_PATH` if the Puppeteer browser cache is unavailable.
