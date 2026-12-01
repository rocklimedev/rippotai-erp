import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CdnModule } from '../cdn/cdn.module';
import { ProjectTemplate } from './project-template.model';
import { ProjectTemplatesController } from './project-templates.controller';

@Module({
  imports: [CdnModule, SequelizeModule.forFeature([ProjectTemplate])],
  controllers: [ProjectTemplatesController],
})
export class ProjectTemplatesModule {}
