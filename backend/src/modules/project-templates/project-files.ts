import { createHash } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import {
  buildFileQueries,
  BuildFileKind,
  projectFileText,
} from './build-project-files';
import {
  generatedFileApproved,
  generatedFileSnapshotVersion,
} from './project-file-approval';

export interface ProjectFile {
  id: string;
  projectId: string;
  typeId: string;
  kind:
    | 'document'
    | 'document-version'
    | 'drawing'
    | 'brief'
    | 'recce'
    | 'scope'
    | 'payment'
    | 'quotation'
    | 'plan'
    | BuildFileKind;
  sourceId: string;
  name: string;
  storageFilename: string | null;
  approved: number;
  archiveReady: number;
  revision: string | null;
  folderCode: string;
  phaseCode: string;
  projectName: string;
  typeName: string | null;
  targetType: 'DRAWING' | 'DOCUMENT' | null;
  state: 'queued' | 'staging' | 'uploading' | 'uploaded' | 'retry' | null;
  transferUpdatedAt?: Date | null;
  staleTransfer?: number;
}

// The document owns the current file's status. Historical versions and drawing
// revisions use their own approval status.
const legacyFiles = `
  SELECT 'document' AS kind, d.id, d.id AS source_id, d.project_id, d.document_type_id,
         COALESCE(NULLIF(d.filename, ''), d.title) AS name, d.storage_filename,
         (d.status = 'approved') AS approved,
         NULL AS phase_code, COALESCE(v.version, d.version) AS revision,
         COALESCE(v.created_at, d.created_at) AS uploaded_at, (v.id IS NOT NULL) AS current_version_alias
    FROM documents d
    LEFT JOIN document_versions v ON v.document_id = d.id AND v.storage_filename = d.storage_filename
  UNION ALL
  SELECT 'document-version', v.id, d.id, d.project_id, d.document_type_id,
         COALESCE(NULLIF(v.filename, ''), CONCAT(d.title, ' ', v.version)),
         v.storage_filename, IF(v.storage_filename = d.storage_filename, d.status = 'approved', v.status = 'approved'),
         NULL, v.version, v.created_at, FALSE
    FROM documents d JOIN document_versions v ON v.document_id = d.id
   WHERE v.storage_filename IS NOT NULL
  UNION ALL
  SELECT 'drawing', r.id, r.id, d.project_id, d.document_type_id,
         COALESCE(NULLIF(r.filename, ''), CONCAT(d.title, ' ', r.revision)),
         r.storage_filename, (r.status IN ('Approved', 'For Construction')), d.phase_code, r.revision, r.created_at, FALSE
    FROM drawings d JOIN drawing_revisions r ON r.drawing_id = d.id
  UNION ALL
  SELECT 'brief', b.id, b.id, b.project_id, t.id, CONCAT('Client Brief V', b.version, '.pdf'),
         'generated-pdf', ${generatedFileApproved('client-brief', 'b', "b.status = 'SIGNED_OFF'")}, NULL, NULL, NULL, FALSE
    FROM project_briefs b JOIN document_types t ON t.code = 'BRIEF_CLIENT_BRIEF'
   WHERE b.deleted_at IS NULL
  UNION ALL
  SELECT 'recce', r.id, r.id, r.project_id, t.id, 'Site Recce.pdf', 'generated-pdf',
         ${generatedFileApproved('site-recce', 'r')}, NULL, NULL, NULL, FALSE
    FROM site_recces r JOIN document_types t ON t.code = 'RECCE_SITE_RECCE'
   WHERE r.deleted_at IS NULL
  UNION ALL
  SELECT 'scope', s.id, s.id, s.project_id, t.id, 'Scope of Work.pdf', 'generated-pdf',
         ${generatedFileApproved('scope-of-work', 's', "UPPER(TRIM(s.status)) IN ('APPROVED', 'SIGNED_OFF')")}, NULL, NULL, NULL, FALSE
    FROM scope_of_work s JOIN document_types t ON t.code = 'BRIEF_SCOPE_OF_WORK'
   WHERE s.deleted_at IS NULL
  UNION ALL
  SELECT 'payment', s.id, s.id, s.project_id, t.id, 'Payment Schedule.pdf',
         CONCAT('generated-pdf:', COALESCE(${generatedFileSnapshotVersion('payment-schedule', 's')}, 1)),
         ${generatedFileApproved('payment-schedule', 's')}, NULL, NULL, NULL, FALSE
    FROM payment_schedules s JOIN document_types t ON t.code = 'PLAN_PAYMENT_SCHEDULE'
   WHERE s.deleted_at IS NULL
  UNION ALL
  SELECT 'plan', a.id, a.id, a.project_id, t.id, 'Plan of Action.pdf',
         CONCAT('generated-pdf:', COALESCE(UNIX_TIMESTAMP(a.published_at), 0)),
         ${generatedFileApproved('plan-of-action', 'a', "a.status = 'PUBLISHED' AND a.published_at IS NOT NULL")}, NULL, NULL, NULL, FALSE
    FROM plan_of_actions a JOIN document_types t ON t.code = 'PLAN_EXECUTION_PLAN'
   WHERE a.deleted_at IS NULL
`;

// Normalize string columns before combining the legacy and Build sources.
// Origin tables need no collation change, and filenames retain Unicode.
const files = `
  SELECT kind, ${projectFileText('id')} AS id, ${projectFileText('source_id')} AS source_id,
         ${projectFileText('project_id')} AS project_id, document_type_id,
         ${projectFileText('name')} AS name, ${projectFileText('storage_filename')} AS storage_filename,
         approved, phase_code, ${projectFileText('revision')} AS revision, uploaded_at, current_version_alias
    FROM (${legacyFiles}) legacy
  UNION ALL
  SELECT 'quotation', ${projectFileText('q.id')}, ${projectFileText('q.id')},
         ${projectFileText('q.project_id')}, t.id,
         ${projectFileText("CONCAT(q.quotation_number, '.pdf')")},
         ${projectFileText("CONCAT('generated-pdf:', q.version, ':', UNIX_TIMESTAMP(q.updated_at))")},
         (q.status IN ('APPROVED', 'ORDERED') AND q.approved_at IS NOT NULL
          AND ${generatedFileApproved('quotation', 'q', 'TRUE')}),
         NULL, ${projectFileText('q.version')}, q.updated_at, FALSE
    FROM procurement_quotations q
    JOIN document_types t ON t.code = CASE q.vendor_kind
      WHEN 'LABOUR' THEN 'VENDOR_QUOTATION'
      WHEN 'MATERIAL' THEN 'MAT_MATERIAL_QUOTATION'
    END
  UNION ALL
  ${buildFileQueries}
`;

const archiveReady = 'COALESCE(f.approved, FALSE)';

const stagingOrder = `
  CASE
    WHEN s.state IN ('uploading', 'staging') AND s.updated_at >= NOW() - INTERVAL 30 MINUTE THEN 0
    WHEN s.state = 'queued' THEN 1
    WHEN s.state IS NULL AND ${archiveReady} AND f.storage_filename IS NOT NULL THEN 2
    WHEN s.state = 'uploaded' THEN 4
    ELSE 3
  END,
  CASE WHEN s.state = 'uploaded' THEN s.updated_at END DESC,
  COALESCE(s.updated_at, f.uploaded_at), f.id`;

// The union combines IDs from ERP tables and synthetic folder IDs from the connection.
const fileType = `(COALESCE(CONVERT(f.document_type_id USING utf8mb4) COLLATE utf8mb4_unicode_ci,
  IF(f.storage_filename LIKE 'generated-xlsx:%', CONCAT('build-', f.kind),
  IF(f.kind = 'drawing',
  IF(COALESCE(f.phase_code, '') REGEXP '^(08|09)_', 'other-build-drawings',
    IF(f.phase_code = '03_PRE_DESIGN', 'other-pre-design-drawings', 'other-drawings')),
  'other-documents'))) COLLATE utf8mb4_unicode_ci)`;

export function projectFileKey(file: ProjectFile) {
  return createHash('sha256')
    .update(
      `${file.kind === 'document-version' ? 'document' : file.kind}:${file.sourceId}:${file.storageFilename}`,
    )
    .digest('hex');
}

export function queryProjectFiles(
  db: Sequelize,
  filter:
    | {
        projectId: string;
        typeIds: string[];
        id?: string;
        kind?: ProjectFile['kind'];
      }
    | { pending: true }
    | { staging: true; typeIds: string[]; sync?: boolean }
    | { check: ProjectFile },
) {
  let where: string;
  let replacements: Record<string, unknown>;
  let limit = '';
  const keepCurrentAlias =
    'id' in filter && filter.id && filter.kind === 'document';
  if ('pending' in filter) {
    where = `${archiveReady} AND f.storage_filename IS NOT NULL
      AND (s.file_key IS NULL OR s.state = 'queued'
        OR (s.state = 'retry' AND s.updated_at < NOW() - INTERVAL 2 MINUTE)
        OR (s.state IN ('staging', 'uploading') AND s.updated_at < NOW() - INTERVAL 30 MINUTE))`;
    replacements = {};
    limit = 'LIMIT 10';
  } else if ('check' in filter) {
    where = `${archiveReady} AND f.source_id = :sourceId
      AND IF(f.kind = 'document-version', 'document', f.kind) = :kind
      AND f.storage_filename = :storageFilename AND f.project_id = :projectId AND ${fileType} = :typeId`;
    const { kind, sourceId, storageFilename, projectId, typeId } = filter.check;
    replacements = {
      kind: kind === 'document-version' ? 'document' : kind,
      sourceId,
      storageFilename,
      projectId,
      typeId,
    };
    limit = 'LIMIT 1';
  } else if ('staging' in filter) {
    if (!filter.typeIds.length) return Promise.resolve([]);
    where = `${fileType} IN (:typeIds) AND ${archiveReady}${filter.sync ? ' AND f.storage_filename IS NOT NULL' : ''}`;
    replacements = { typeIds: filter.typeIds };
  } else {
    if (!filter.typeIds.length) return Promise.resolve([]);
    where = `f.project_id = :projectId AND ${fileType} IN (:typeIds)`;
    replacements = { ...filter };
    if (filter.id) {
      where += ' AND f.id = :id AND f.kind = :kind';
      limit = 'LIMIT 1';
    }
  }

  return db.query<ProjectFile>(
    `
    SELECT f.id, f.kind, f.source_id AS sourceId, f.project_id AS projectId, f.name,
           ${fileType} AS typeId, f.storage_filename AS storageFilename,
           f.approved, ${archiveReady} AS archiveReady, f.revision, COALESCE(dt.code, '') AS folderCode,
           COALESCE(dt.phase_code, f.phase_code, '') AS phaseCode,
           p.name AS projectName, dt.name AS typeName, dt.target_type AS targetType, s.state,
           s.updated_at AS transferUpdatedAt,
           (s.state IN ('staging', 'uploading') AND s.updated_at < NOW() - INTERVAL 30 MINUTE) AS staleTransfer
      FROM (${files}) f
      JOIN projects p ON p.id = f.project_id AND p.deleted_at IS NULL
      LEFT JOIN document_types dt ON dt.id = f.document_type_id AND dt.is_active = 1
      LEFT JOIN project_file_nas_transfers s ON s.file_key =
        SHA2(CONCAT(IF(f.kind = 'document-version', 'document', f.kind), ':', f.source_id, ':', f.storage_filename), 256)
     WHERE (f.document_type_id IS NULL OR dt.id IS NOT NULL) AND (${where})
       ${keepCurrentAlias ? '' : 'AND NOT f.current_version_alias'}
     ORDER BY ${
       'pending' in filter
         ? "IF(s.state = 'queued', 0, 1), s.updated_at, f.uploaded_at, f.id"
         : 'staging' in filter
           ? stagingOrder
           : 'f.name, f.uploaded_at DESC, f.id'
     }
     ${limit}
  `,
    { type: QueryTypes.SELECT, replacements },
  );
}
