import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import type { Response } from 'express';
import { readFile } from 'node:fs/promises';
import { CurrentUser } from '@/common/decorator/current-user.decorator';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import {
  downloadDisposition,
  projectDownloadName,
} from '@/common/download-name';
import { assertDocumentTypeAccess } from '@/common/security/document-type-access';
import type { DocumentTypeActor } from '@/common/security/document-type-access';
import { DiskUploadInterceptor, UploadRateGuard } from '../cdn/upload-security';
import {
  appendContractSignature,
  loadContractTemplate,
  prependContractNotes,
} from './contract-template-pdf';
import {
  ContractTemplate,
  ContractTemplateKind,
} from './models/contract-template.model';
import { DocumentType } from './models/document-type.model';
import { UserSignaturesService } from '../users/user-signature.service';
import { Project } from '../projects/models/projects.model';

class SaveTemplateDto {
  @IsString()
  @MaxLength(160)
  name: string;
}

class DownloadTemplateDto {
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  signatureName?: string;

  @IsOptional()
  @IsBoolean()
  consentToSign?: boolean;
}

@Controller('contract-templates')
export class ContractTemplatesController {
  constructor(
    @InjectModel(ContractTemplate)
    private readonly templates: typeof ContractTemplate,
    @InjectModel(DocumentType)
    private readonly documentTypes: typeof DocumentType,
    @InjectModel(Project) private readonly projects: typeof Project,
    private readonly signatures: UserSignaturesService,
  ) {}

  private async assertAccess(
    kind: ContractTemplateKind,
    user: DocumentTypeActor,
  ) {
    const code =
      kind === ContractTemplateKind.Contract
        ? 'PLAN_SIGNED_CONTRACT'
        : 'PLAN_SIGNED_AGREEMENT';
    const type = await this.documentTypes.findOne({
      where: { code },
      attributes: ['id'],
    });
    if (!type) throw new NotFoundException('Document type not found.');
    assertDocumentTypeAccess(user, type.id, 'read');
  }

  @Get(':kind')
  @RequirePermission('documents:read')
  async list(
    @Param('kind', new ParseEnumPipe(ContractTemplateKind))
    kind: ContractTemplateKind,
    @CurrentUser() user: DocumentTypeActor,
  ) {
    await this.assertAccess(kind, user);
    return this.templates.findAll({
      where: { kind },
      attributes: ['id', 'name'],
      order: [
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
    });
  }

  @Post(':kind')
  @RequirePermission('settings:update')
  @UseGuards(UploadRateGuard)
  @UseInterceptors(DiskUploadInterceptor)
  async save(
    @Param('kind', new ParseEnumPipe(ContractTemplateKind))
    kind: ContractTemplateKind,
    @CurrentUser() user: DocumentTypeActor,
    @Body() body: SaveTemplateDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<{ id: string; name: string }> {
    await this.assertAccess(kind, user);
    const name = body.name.trim();
    if (!name) throw new BadRequestException('Enter a template name.');
    if (
      !file ||
      file.mimetype !== 'application/pdf' ||
      file.size > 10 * 1024 * 1024
    )
      throw new BadRequestException(
        'Choose a PDF template no larger than 10 MB.',
      );
    const pdf = await readFile(file.path);
    await loadContractTemplate(pdf);
    const template = await this.templates.create({ name, kind, pdf });
    return { id: template.id, name: template.name };
  }

  @Post(':kind/:id/download')
  @RequirePermission('documents:read')
  async download(
    @Param('kind', new ParseEnumPipe(ContractTemplateKind))
    kind: ContractTemplateKind,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: DownloadTemplateDto,
    @CurrentUser()
    user: DocumentTypeActor & { id: string; permissions: string[] },
    @Res() response: Response,
  ) {
    await this.assertAccess(kind, user);
    const template = await this.templates.findOne({ where: { id, kind } });
    if (!template) throw new NotFoundException('Template not found.');
    const signature = body.signatureName?.trim().replace(/\s+/g, ' ');
    const signing = body.signatureName != null || body.consentToSign === true;
    if (signing && (!signature || body.consentToSign !== true))
      throw new BadRequestException(
        'Enter your full name and confirm your intent to sign.',
      );
    const image = signing ? await this.signatures.documentImage(user.id) : null;
    if (signing && !image)
      throw new BadRequestException(
        'Upload a signature in Settings before e-signing.',
      );
    const document = await prependContractNotes(template.pdf, body.notes ?? '');
    const pdf = signature
      ? await appendContractSignature(
          document,
          signature,
          user.id,
          new Date(),
          image,
        )
      : document;
    const project =
      body.projectId && user.permissions.includes('projects:read')
        ? await this.projects.findByPk(body.projectId, { attributes: ['name'] })
        : null;
    response
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': downloadDisposition(
          projectDownloadName({
            project: project?.name,
            document: signature ? `${template.name} Signed` : template.name,
          }),
        ),
        'Cache-Control': 'no-store',
      })
      .send(pdf);
  }
}
