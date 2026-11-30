import { Module } from '@nestjs/common';
import { NotificationsModule } from '../engagement/notifications.module';
import { CdnModule } from '../cdn/cdn.module';
import { DocFlowModule } from '../doc-flow/doc-flow.module';
import {
  ClientPortalController,
  PublicClientController,
} from './client-portal.controller';
import { ClientPortalService } from './client-portal.service';

@Module({
  imports: [NotificationsModule, CdnModule, DocFlowModule],
  controllers: [ClientPortalController, PublicClientController],
  providers: [ClientPortalService],
})
export class ClientPortalModule {}
