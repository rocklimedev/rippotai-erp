import { ProcurementSheetSetting } from './models/procurement-sheet-setting.model';
import { Module } from '@nestjs/common';
import { CdnModule } from '../cdn/cdn.module';
import { SequelizeModule } from '@nestjs/sequelize';

import {
  MaterialRequirement,
  SampleBoard,
  MaterialRateSheet,
  MaterialEstimate,
  PurchaseOrder,
  PurchaseOrderItem,
  DeliveryChallan,
  DeliveryChallanItem,
  InventoryTransaction,
  MaterialMaster,
  MaterialProcurement,
  MaterialProcurementItem,
} from './models';
import { MaterialRequirementService } from './services/material-requirement.service';
import { SampleBoardService } from './services/sample-board.service';
import { MaterialRateSheetService } from './services/material-rate-sheet.service';
import { MaterialEstimateService } from './services/material-estimate.service';
import { PurchaseOrderService } from './services/purchase-order.service';
import { DeliveryChallanService } from './services/delivery-challan.service';
import { InventoryService } from './services/inventory.service';
import { InventoryController } from './controllers/inventory.controller';
import { MaterialMasterService } from './services/material-master.service';

import { MaterialRequirementController } from './controllers/material-requirement.controller';
import { SampleBoardController } from './controllers/sample-board.controller';
import { MaterialRateSheetController } from './controllers/material-rate-sheet.controller';
import { MaterialEstimateController } from './controllers/material-estimate.controller';
import { PurchaseOrderController } from './controllers/purchase-order.controller';
import { DeliveryChallanController } from './controllers/delivery-challan.controller';
import { MaterialMasterController } from './controllers/material-master.controller';
import { Vendor } from '../vendors/models/vendors.model';
import { Unit } from '../metas/models/unit.model';
import { MaterialVendor } from './models/material-vendor.model';
import { WorkOrdersController } from './controllers/work-orders.controller';
import { WorkOrdersService } from './services/work-orders.service';

import { WorkOrder } from './models/work-order.model';
import { WorkOrderItem } from './models/work-order-item.model';
import { WorkOrderPaymentStage } from './models/work-order-payment-stage.model';
import { WorkOrderTerm } from './models/work-order-term.model';
import { Project } from '../projects/models/projects.model';
import { TermsTemplate } from '../metas/models/terms-templates.model';
import { MaterialProcurementService } from './services/material-procurement.service';
import { MaterialProcurementController } from './controllers/material-procurement.controller';
import { Boq } from '../boqs/models/boq.model';
import { VendorRateComparison } from './models/vendor-rate-comparison.model';
import { VendorRateComparisonController } from './controllers/vendor-rate-comparison.controller';
import { VendorRateComparisonService } from './services/vendor-rate-comparison.service';
import { VendorTrade } from './models/vendor-trade.model';
import { VendorTradeService } from './services/vendor-trade.service';
import { VendorTradeController } from './controllers/vendor-trade.controller';

/**
 * Material & Procurement module — Sequelize (MySQL) edition.
 *
 * Covers the full lifecycle described by the spec:
 *  1. Material requirements captured from the design team.
 *  2. Sourcing & sample boards / rate sheets, each with approval status.
 *  3. Material estimate → approval.
 *  4. Purchase orders raised directly from approved estimates, rate
 *     comparisons, requirements or manually, with
 *     line-item ordered-vs-delivered tracking.
 *  5. Staged deliveries: delivery challans logged against a PO and
 *     tagged to the site stage that needs them.
 *  6. Site inventory register: live stock with inward / outward /
 *     adjustment / damage transactions, reconciled against POs.
 *  7. Material Master: centralized catalogue of materials with
 *     vendor, category, specification, unit and HSN information.
 */
@Module({
  imports: [
    CdnModule,
    SequelizeModule.forFeature([
      Boq,
      VendorRateComparison,
      VendorTrade,
      MaterialRequirement,
      SampleBoard,
      MaterialRateSheet,
      MaterialEstimate,
      PurchaseOrder,
      PurchaseOrderItem,
      DeliveryChallan,
      DeliveryChallanItem,

      MaterialMaster,
      Vendor,
      Unit,
      Project,
      MaterialVendor,

      // Material Procurement
      MaterialProcurement,
      MaterialProcurementItem,
      ProcurementSheetSetting,

      // Inventory
      InventoryTransaction,

      WorkOrder,
      WorkOrderItem,
      WorkOrderPaymentStage,
      WorkOrderTerm,
      TermsTemplate,
    ]),
  ],

  controllers: [
    VendorRateComparisonController,
    VendorTradeController,
    MaterialRequirementController,
    SampleBoardController,
    MaterialRateSheetController,
    MaterialEstimateController,
    PurchaseOrderController,
    DeliveryChallanController,
    WorkOrdersController,
    InventoryController, // site inventory ledger (was not registered → every /inventory/* call 404'd)

    // Material Master
    MaterialMasterController,
    MaterialProcurementController,
  ],

  providers: [
    VendorRateComparisonService,
    VendorTradeService,
    MaterialRequirementService,
    SampleBoardService,
    MaterialRateSheetService,
    MaterialEstimateService,
    WorkOrdersService,
    DeliveryChallanService,
    PurchaseOrderService,
    InventoryService,

    // Material Master
    MaterialMasterService,
    MaterialProcurementService,
  ],

  exports: [
    MaterialRequirementService,
    SampleBoardService,
    MaterialRateSheetService,
    MaterialEstimateService,
    DeliveryChallanService,
    WorkOrdersService,
    InventoryService,
    PurchaseOrderService,

    // Material Master
    MaterialMasterService,
    MaterialProcurementService,
  ],
})
export class MaterialProcurementModule {}
