# Design Studio

Design Studio tracks drawings against projects and provides project drawing views, upload and preview. The [Design Studio routes](../../rippotai-erp-frontend/src/router/routes/design-studio.routes.jsx) connect the register, upload, detail and editing screens. The [design pages](../../rippotai-erp-frontend/src/pages/design-studio) and [project upload components](../../rippotai-erp-frontend/src/components/projects/upload-docs) show how files enter those workflows.

Follow a drawing through project selection, drawing metadata, upload, preview and a later revision. The drawing is the recognizable project record, and revision download requests identify the revision whose bytes are needed. The [drawing room migration](../../backend/migrations/20261130_drawing_room_name.sql) adds room metadata. The [Design Studio widgets](../../rippotai-erp-frontend/src/widgets/design-studio/index.jsx) and [dashboard configuration](../../backend/src/config/dashboard-widgets.config.ts) connect design metrics to the dashboard.

## Drawing docket in progress

The working tree adds [CreateDocketPage](../../rippotai-erp-frontend/src/pages/design-studio/CreateDocketPage.jsx), the [docket workspace](../../rippotai-erp-frontend/src/pages/design-studio/DrawingDocketWorkspace.jsx) and [PDF assembly](../../rippotai-erp-frontend/src/pages/design-studio/drawingDocketPdf.js). The workspace uses local input files or eligible project drawings, previews sheets, lets the user assemble the pages in order, and builds a PDF with an optional index. Project revisions enter through an authenticated download. PDF assembly happens in the browser.

Verify a mixed docket assembled from a local file and a project revision. Check preview, page order, selected revision, the optional index, download, and restricted access to project drawings. Treat the docket behavior here as a description of the working tree.
