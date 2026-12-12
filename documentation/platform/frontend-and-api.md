# Frontend and API

A feature typically starts with a [route definition](../../rippotai-erp-frontend/src/router/routes), then a page or workspace, an API module, and a NestJS controller and service in [backend/src/modules](../../backend/src/modules). Route metadata controls how users reach the page. API authorization controls access to records and operations.

Use the existing domain API module and its Redux Toolkit Query hooks for server data. Keep transient workspace state near the page that owns it. After a successful mutation, refresh the queries that show the affected record, counts and lists. Follow the shared UI patterns for forms, loading, errors and empty states. See [state management](state-management.md), [routing](routing.md) and [design system](DESIGN_SYSTEM.md).

Downloads, PDFs and images can need the response stream, raw bytes, MIME type or filename. Read those through the shared file helpers so the request uses the intended authentication mode and handles private content consistently. File transfer destinations and authorization are described in [file storage and NAS](../storage/file-storage-and-nas.md).

## Request layer in progress

The working tree introduces [api-client.js](../../rippotai-erp-frontend/src/lib/api-client.js), [request-response.js](../../rippotai-erp-frontend/src/lib/request-response.js) and [response.api.js](../../rippotai-erp-frontend/src/api/meta/response.api.js). The imperative client retains `data`, `status` and response headers for existing callers. It handles JSON, FormData, blobs and array buffers. The response adapter dispatches an RTK Query endpoint and returns the response to callers that need it. It accepts an abort signal and distinguishes anonymous from staff requests.

Validate both ordinary data operations and special responses when finishing this change. Exercise a protected file preview, an export with its filename, a multipart upload, a cancelled request, an authentication failure and an anonymous client link. Run the frontend `test:session` script for the checked-in session and request coverage.
