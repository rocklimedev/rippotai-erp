import { ProcurementQuotationPdfService } from '../procurement-quotations/procurement-quotation-pdf.service';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { finished } from 'node:stream/promises';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { PROJECT_FINANCIAL_VALUES_PERMISSION } from '@/common/security/project-financial-values';
import { BriefPdfService } from '../brief/brief-pdf.service';
import { CdnService } from '../cdn/cdn.service';
import { NasService, projectArchiveRoot } from '../cdn/nas.service';
import { PaymentSchedulePdfService } from '../payments/payment-schedule-pdf.service';
import { PlanOfActionPdfService } from '../plan-of-action/plan-of-action-pdf.service';
import { SiteReccePdfService } from '../reki/reki-pdf.service';
import { ScopeOfWorkPdfService } from '../scope-of-work/scope-of-work-pdf.service';
import { libraryFolder, otherLibraryFolders } from './library-folders';
import { buildFileTypes, isBuildFileKind } from './build-project-files';
import { buildProjectWorkbook } from './build-project-workbook';
import {
  ProjectFile,
  projectFileKey,
  queryProjectFiles,
} from './project-files';

export function projectArchivesEnabled() {
  return process.env.NAS_PROJECT_FILES_ENABLED === 'true';
}

function pathLabel(value: string) {
  return (
    value
      .replace(/[^a-zA-Z0-9_ -]+/g, '-')
      .trim()
      .slice(0, 80) || 'File'
  );
}

function archiveFolderName(name: string) {
  return name.replace(/[/\\<>:"|?*\p{Cc}]/gu, '-').replace(/[. ]+$/, '') || '_';
}

@Injectable()
export class ProjectFileNasWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProjectFileNasWorker.name);
  private timer?: NodeJS.Timeout;
  private run?: Promise<void>;
  private stopping = false;

  constructor(
    @InjectConnection() private readonly db: Sequelize,
    private readonly cdn: CdnService,
    private readonly nas: NasService,
    private readonly briefs: BriefPdfService,
    private readonly scopes: ScopeOfWorkPdfService,
    private readonly plans: PlanOfActionPdfService,
    private readonly recces: SiteReccePdfService,
    private readonly payments: PaymentSchedulePdfService,
    private readonly quotations: ProcurementQuotationPdfService,
  ) {}

  onModuleInit() {
    if (
      !projectArchivesEnabled() ||
      !this.nas.enabled() ||
      process.env.NAS_PROJECT_FILES_WORKER_ENABLED !== 'true'
    )
      return;
    if (!projectArchiveRoot()) {
      this.logger.warn(
        'NAS archive worker paused: NAS_PROJECT_FILES_PATH must point to the project archive share',
      );
      return;
    }
    this.timer = setInterval(() => this.poll(), 15_000);
    this.timer.unref();
    this.poll();
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearInterval(this.timer);
    await this.run;
  }

  private poll() {
    if (this.run || this.stopping) return;
    this.run = this.transferPending()
      .catch(() =>
        this.logger.warn('Could not scan project files for NAS transfer'),
      )
      .finally(() => {
        this.run = undefined;
      });
  }

  private async transferPending() {
    for (const file of await queryProjectFiles(this.db, { pending: true })) {
      if (this.stopping) break;
      await this.transfer(file);
    }
  }

  private async setState(key: string, state: ProjectFile['state']) {
    await this.db.query(
      'UPDATE project_file_nas_transfers SET state = :state, updated_at = NOW() WHERE file_key = :key',
      { replacements: { key, state } },
    );
  }

  private async stage(file: ProjectFile, stagedPath: string) {
    if (isBuildFileKind(file.kind)) {
      const workbook = await buildProjectWorkbook(
        this.db,
        file.kind,
        {
          id: file.id,
          projectId: file.projectId,
        },
        true,
      );
      await writeFile(stagedPath, workbook, { mode: 0o600 });
      return;
    }
    if (
      file.kind === 'brief' ||
      file.kind === 'recce' ||
      file.kind === 'scope' ||
      file.kind === 'payment' ||
      file.kind === 'quotation' ||
      file.kind === 'plan'
    ) {
      const generator = {
        brief: this.briefs,
        recce: this.recces,
        scope: this.scopes,
        payment: this.payments,
        plan: this.plans,
      };
      const actor = {
        id: 'nas-archive',
        email: '',
        name: 'NAS Archive',
        roleId: null,
        roleName: 'SUPERADMIN',
        permissions: [
          'projects:read',
          'project-briefs:read',
          'clients:read',
          PROJECT_FINANCIAL_VALUES_PERMISSION,
        ],
      };
      const pdf = file.kind === 'quotation'
        ? await this.quotations.export(file.id, Number(file.revision), actor)
        : await generator[file.kind].export(file.id, actor);
      await writeFile(stagedPath, pdf.bytes, { mode: 0o600 });
      return;
    }
    if (!file.storageFilename) return;
    const output = createWriteStream(stagedPath, { mode: 0o600 });
    const done = finished(output);
    void done.catch(() => undefined);
    try {
      await this.cdn.streamFile(file.storageFilename, output);
      await done;
    } finally {
      output.destroy();
      await done.catch(() => undefined);
    }
  }

  private async transfer(file: ProjectFile) {
    if (!file.storageFilename) return;
    const key = projectFileKey(file);
    // Use a conditional claim so multiple instances cannot normally stage the same source.
    const [, count] = await this.db.query(
      `UPDATE project_file_nas_transfers SET state = 'staging', updated_at = NOW()
       WHERE file_key = :key AND (
         state = 'queued' OR (state = 'retry' AND updated_at < NOW() - INTERVAL 2 MINUTE)
         OR (state IN ('staging', 'uploading') AND updated_at < NOW() - INTERVAL 30 MINUTE)
       )`,
      { replacements: { key }, type: QueryTypes.UPDATE },
    );
    if (!count) {
      const [, inserted] = await this.db.query(
        `INSERT IGNORE INTO project_file_nas_transfers (file_key, state) VALUES (:key, 'staging')`,
        { replacements: { key }, type: QueryTypes.INSERT },
      );
      if (!inserted) return;
    }
    let scratch: string | undefined;
    let step = 'staging';
    try {
      scratch = await mkdtemp(join(tmpdir(), 'inos-project-file-'));
      const stagedPath = join(scratch, 'file');
      await this.stage(file, stagedPath);
      step = 'checking archive eligibility';
      const [eligibleFile] = await queryProjectFiles(this.db, { check: file });
      if (!eligibleFile) {
        await this.setState(key, 'retry');
        return;
      }
      await this.setState(key, 'uploading');
      const type = isBuildFileKind(eligibleFile.kind)
        ? { name: buildFileTypes[eligibleFile.kind].name, folder: 'Build' }
        : eligibleFile.typeName === null
          ? otherLibraryFolders[
              eligibleFile.typeId as keyof typeof otherLibraryFolders
            ]
          : {
              name: eligibleFile.typeName,
              ...libraryFolder({
                code: eligibleFile.folderCode,
                phaseCode: eligibleFile.phaseCode,
                targetType: eligibleFile.targetType ?? 'DOCUMENT',
              }),
            };
      const subfolder = 'subfolder' in type ? type.subfolder : undefined;
      const extension = extname(file.name) || extname(file.storageFilename);
      const safeExtension = /^\.[A-Za-z0-9]{1,16}$/.test(extension)
        ? extension
        : '';
      const revisionPrefix = file.revision
        ? `${pathLabel(file.revision).slice(0, 24)}-`
        : '';
      step = 'uploading to NAS';
      await this.nas.archiveProjectFile(
        [
          archiveFolderName(eligibleFile.projectName),
          type.folder,
          ...(subfolder
            ? [subfolder === 'pre-design' ? 'Pre Design' : 'Drawings']
            : []),
          archiveFolderName(type.name),
          `${revisionPrefix}File-${key}-${pathLabel(file.name.slice(0, file.name.length - extname(file.name).length))}${safeExtension}`,
        ],
        stagedPath,
      );
      step = 'saving transfer status';
      await this.setState(key, 'uploaded');
    } catch (error) {
      await this.setState(key, 'retry');
      const code = (error as { code?: unknown })?.code;
      const detail =
        typeof code === 'number' ||
        (typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code))
          ? ` (${code})`
          : '';
      this.logger.warn(
        `Project file transfer will retry after failure while ${step}${detail}`,
      );
    } finally {
      if (scratch)
        await rm(scratch, { recursive: true, force: true }).catch(
          () => undefined,
        );
    }
  }
}
