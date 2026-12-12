# Rippotai ERP documentation

Rippotai ERP brings project delivery into one workspace. Design covers CRM, project setup and drawing work. Build covers procurement, commercial records and site operations. The Projects workspace ties both areas to the same project, client, team and document history.

| Area            | Start here                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Platform        | [Architecture and local setup](platform/architecture-and-setup.md) and [frontend and API](platform/frontend-and-api.md) |
| Access          | [RBAC and access architecture](access/identity-and-permissions.md)                                                      |
| Projects        | [CRM, project setup and planning](projects/crm-projects-and-planning.md)                                                |
| Design          | [Design Studio and drawing revisions](design/design-studio.md)                                                          |
| Documents       | [Document control and approvals](documents/documents-and-approvals.md)                                                  |
| Commercial      | [BOQ, procurement and ledger](commercial/procurement-and-ledger.md)                                                     |
| Site operations | [Visits, reporting, quality and handover](site-operations/site-operations.md)                                           |
| Storage         | [File delivery, CDN and NAS](storage/file-storage-and-nas.md)                                                           |
| Command Center  | [Dashboards, gates and evidence](command-center/README.md)                                                              |
| Search          | [Indexing and record visibility](search/README.md)                                                                      |
| Integrations    | [Provider connections, sync and notifications](integrations/README.md)                                                  |
| Delivery        | [Verification, migrations and deployment](delivery/delivery-and-maintenance.md)                                         |
| History         | [Implementation timeline](history/implementation-history.md)                                                            |

The opening guide in each module explains how the workflow operates. Module folders also hold detailed runbooks and technical notes. [Templates](templates) holds the reference documents and spreadsheets used to develop the ERP forms and outputs. [Implementation guide](updatefd_documentation/README.md) provides a reading order across modules. Historical release and audit material lives under [history](history).

# ERP implementation guide

Start with the [module map](../README.md) to find the current guides. Each guide lives with its module’s detailed notes so the workflow and its runbooks can be maintained together.

For an end-to-end read, follow a lead through [project setup and planning](../projects/crm-projects-and-planning.md), into [Design Studio](../design/design-studio.md) and [document review](../documents/documents-and-approvals.md), then through [procurement](../commercial/procurement-and-ledger.md) and [site execution](../site-operations/site-operations.md). Those records supply the [Command Center](../command-center/README.md) portfolio view.

Read [RBAC and access](../access/identity-and-permissions.md) alongside the workflow to understand who can act and what they can see. [Storage](../storage/file-storage-and-nas.md) explains where files go and how downloads work. [Delivery and maintenance](../delivery/delivery-and-maintenance.md) explains how the team verifies and ships changes.

When changing a module’s behavior, update its opening guide with the user entry point, what the system records, how access or review affects the next step, and what to verify. Keep citations to implementation and deeper runbooks next to the details they support. The [implementation timeline](../history/implementation-history.md) records the reviewed baseline and subsequent working-tree observations.
