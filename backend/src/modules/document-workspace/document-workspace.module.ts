import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { DeliveryChallan } from '@/modules/material-procurement/models/delivery-challan.model';
import { DeliveryChallanItem } from '@/modules/material-procurement/models/delivery-challan-item.model';
import { PurchaseOrder } from '@/modules/material-procurement/models/purchase-order.model';
import { PurchaseOrderItem } from '@/modules/material-procurement/models/purchase-order-item.model';
import { WorkOrder } from '@/modules/material-procurement/models/work-order.model';
import { WorkOrderItem } from '@/modules/material-procurement/models/work-order-item.model';
import { ProcurementQuotation } from '@/modules/procurement-quotations/models/procurement-quotation.model';
import { ProcurementQuotationItem } from '@/modules/procurement-quotations/models/procurement-quotation-item.model';
import { DocumentWorkspaceActivity } from './models/document-workspace-activity.model';
import { DocumentWorkspaceRevision } from './models/document-workspace-revision.model';
import { DocumentWorkspaceService } from './document-workspace.service';
import {
  DeliveryChallanWorkspaceController,
  PurchaseOrderWorkspaceController,
  QuotationWorkspaceController,
  WorkOrderWorkspaceController,
} from './document-workspace.controller';

@Module({
  imports: [
    SequelizeModule.forFeature([
      DocumentWorkspaceActivity,
      DocumentWorkspaceRevision,
      PurchaseOrder,
      PurchaseOrderItem,
      WorkOrder,
      WorkOrderItem,
      DeliveryChallan,
      DeliveryChallanItem,
      ProcurementQuotation,
      ProcurementQuotationItem,
    ]),
  ],
  controllers: [
    PurchaseOrderWorkspaceController,
    WorkOrderWorkspaceController,
    DeliveryChallanWorkspaceController,
    QuotationWorkspaceController,
  ],
  providers: [DocumentWorkspaceService],
  exports: [DocumentWorkspaceService],
})
export class DocumentWorkspaceModule {}
