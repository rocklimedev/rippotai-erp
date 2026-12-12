# File storage and NAS

The ERP keeps file references on the owning project, drawing revision, document version or attachment. The [CDN module](../../backend/src/modules/cdn) owns storage policy and private file delivery. The browser uses the API or eligible signed file URLs to access private content.

Public profile images remain on CDN. The configured NAS threshold controls eligible private uploads when NAS is enabled. If the backend cannot reach NAS and staging is enabled, an upload can land in private CDN staging for delayed transfer. The stored key identifies which provider to read from, so an existing file remains addressable after a threshold change. The [rollout notes](../../migration.md) explain provider keys and staging behavior.

The project file manager has a separate project transfer workflow. Check the [file manager controller](../../backend/src/modules/project-templates/project-files.controller.ts), [NAS queue worker](../../backend/src/modules/project-templates/project-file-nas.worker.ts) and [build file queue migration](../../backend/migrations/20261209_build_file_nas_queue.sql) when changing project file requests or NAS delivery.

## Check a rollout

1. Verify ERP-server reachability, NAS credentials and host verification using the [NAS setup guide](NAS-SETUP.md) and [VPN runbook](NAS-VPN-RUNBOOK.md).
2. Exercise a small private upload, a NAS-eligible upload and a staged upload that completes after connectivity returns. Reopen the reference from the owning record after each transfer.
3. Check access with a staff member who can see the record and with a user outside its scope. Exercise range requests and generated filenames when changing download behavior.

See [CDN transfers](cdn-transfers.md) and [confidential files](confidential-files.md) for operational details.
