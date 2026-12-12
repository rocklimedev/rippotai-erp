# Commercial and procurement workflows

Use the BOQ to capture work items, quantities, units and rates. Procurement then tracks purchasing requirements and can compare vendor offers. Financial records cover schedules and collections. Check the relevant record's source and approved values when transferring data from one workflow to another.

## From scope to order

The BOQ describes the quantified work the project needs. A rate comparison answers a different question for the buying team: which vendor offer should be selected for the items being evaluated? A comparison can use BOQ data or be prepared independently. Check that competing offers use compatible quantities and units before comparing totals.

A procurement quotation records the commercial lines for the selected supplier and can lead to a purchase or work order. The order is the operational record the team uses to track the commitment. Payment schedules and collections track when project money is due or received. A client collection can be linked to a milestone so the receipt can be understood in its project context.

| Step | Where to trace it |
| --- | --- |
| Estimate scope and quantities | [BOQ backend](../../backend/src/modules/boqs), [BOQ pages](../../rippotai-erp-frontend/src/pages/boq), [budget guides](budget-guides.md) |
| Organize materials and brands | [Material procurement](../../backend/src/modules/material-procurement), [material palette](../../backend/src/modules/material-palette), [procurement custom fields migration](../../backend/migrations/20261125_procurement_item_custom_fields.sql) |
| Compare suppliers | [Vendor rate comparisons](VENDOR_RATE_COMPARISONS.md), [comparison without BOQ migration](../../backend/migrations/20261116_vendor_comparison_without_boq.sql) |
| Prepare procurement quotations and orders | [Procurement quotation module](../../backend/src/modules/procurement-quotations), [procurement quotation migration](../../backend/migrations/20261114_quotation_procurement.sql), [procurement quotation UI](../../rippotai-erp-frontend/src/pages/procurement-quotations) |
| Track payments and collections | [Payments module](../../backend/src/modules/payments), [ledger routes](../../rippotai-erp-frontend/src/router/routes/ledger.routes.jsx), [collection milestone migration](../../backend/migrations/20261210_client_collection_milestone.sql) |

The November 10 migration removed an older quotation and shortlist data model. Subsequent migrations introduced procurement quotations and standalone vendor comparison. Several quotation surfaces remain in the repository, including the separate vendor app. Trace by active route, controller and table when maintaining these workflows or moving data. See [implementation history](../history/implementation-history.md).

Verify a multi-line record from input through totals, selection, document generation and any order or ledger handoff. Include a user with limited financial permissions and compare the screen and exported output.
