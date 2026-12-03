import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CdnModule } from '../cdn/cdn.module';
import { DocumentType } from '../documents/models/document-type.model';
import { Project } from '../projects/models/projects.model';
import { MaterialPaletteController } from './material-palette.controller';

@Module({
  imports: [CdnModule, SequelizeModule.forFeature([Project, DocumentType])],
  controllers: [MaterialPaletteController],
})
export class MaterialPaletteModule {}
