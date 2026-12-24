import { ForbiddenException } from '@nestjs/common';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { hiddenDocumentTypes } from '@/common/security/document-type-access';
import {
  canOpenProjectDocumentRoute,
  uploadedDocumentRoute,
} from '@/common/security/project-document-access';
import { DocumentType } from '../documents/models/document-type.model';
import { canReadTemplateType } from './template-type-access';

type LibraryRoute = '/projects/templates' | '/projects/file-manager';

export function assertLibraryAccess(actor: CurrentUserPayload, route: LibraryRoute = '/projects/templates') {
  if (
    actor.roleName?.trim().toUpperCase() === 'CLIENT' ||
    !canOpenProjectDocumentRoute(actor, route) ||
    !canOpenProjectDocumentRoute(actor, '/command-center/file-manager')
  ) {
    throw new ForbiddenException('File library is unavailable');
  }
}

export async function visibleLibraryTypes(actor: CurrentUserPayload, route?: LibraryRoute) {
  assertLibraryAccess(actor, route);
  const hidden = new Set(hiddenDocumentTypes(actor));
  const types = (
    await DocumentType.findAll({
      where: { isActive: true },
      attributes: ['id', 'name', 'code', 'phaseCode', 'targetType'],
      order: [
        ['phaseCode', 'ASC'],
        ['sequence', 'ASC'],
        ['id', 'ASC'],
      ],
    })
  ).filter(
    (type) =>
      !hidden.has(type.id.toLowerCase()) && canReadTemplateType(actor, type),
  );
  const brief = types.find(({ code }) => code === 'BRIEF_CLIENT_BRIEF');
  return brief ? [brief, ...types.filter((type) => type !== brief)] : types;
}

export function libraryFolder(
  type: Pick<DocumentType, 'code' | 'phaseCode' | 'targetType'>,
) {
  if (
    type.code === 'VENDOR_QUOTATION' ||
    (/^(MAT|EXEC|HANDOVER)_|AGREEMENT|PURCHASE_ORDER|WORK_ORDER|CHALLAN|PROCUREMENT|INVENTORY/.test(
      type.code,
    ) &&
      type.code !== 'MATERIAL_PALETTE') ||
    /^(08|09)_/.test(type.phaseCode)
  ) {
    return { folder: 'Build' };
  }
  const drawing = type.targetType === 'DRAWING';
  if (
    uploadedDocumentRoute(type.code, type.phaseCode, drawing) ===
    '/design/pre-design'
  ) {
    return { folder: 'Design', subfolder: 'pre-design' };
  }
  return { folder: 'Design', ...(drawing ? { subfolder: 'drawings' } : {}) };
}

export const otherLibraryFolders = {
  'other-documents': { name: 'Other Documents', folder: 'Design' },
  'other-drawings': {
    name: 'Other Drawings',
    folder: 'Design',
    subfolder: 'drawings',
  },
  'other-build-drawings': { name: 'Other Drawings', folder: 'Build' },
  'other-pre-design-drawings': {
    name: 'Other Drawings',
    folder: 'Design',
    subfolder: 'pre-design',
  },
} as const;
