# Command Center and dashboards

Command Center turns live project work into a portfolio view. It summarizes project health, stage readiness, pending actions, documents and drawings, and team workload. A project lead can move from a portfolio signal into the project, inspect the supporting record in the evidence drawer, and take the available action there.

## Evidence and stage readiness

A stage can require documents or drawings before the team clears its gate. When a checklist opens an upload, Command Center fixes the project and evidence type and reuses the ordinary upload form. The resulting record goes into the same document or drawing register used by the project workspace. Review stays with the owning workflow. A successful approval can satisfy the linked requirement and refresh gate readiness. Clearing the gate is a separate action.

Drawing requirements can depend on multiple sheets. Approving one sheet updates that revision, and the requirement completes once every applicable, non-superseded sheet has been approved. A replacement revision can reopen review, so an earlier approval does not stand in for the new evidence.

## Portfolio reads and refresh

A shared Redis-backed portfolio snapshot feeds several panels. Results are fresh for 15 seconds. An older snapshot within the 120-second TTL can be returned while a refresh runs in the background. Writes to relevant domain models invalidate the snapshot generation after commit. The explicit refresh action forces a new generation. Approval and gate mutations evaluate their own access and workflow rules against the underlying records.

The personal dashboard uses registered widgets, with matching backend configuration for data requirements. When maintaining a widget, trace the displayed total to the query, its filters and the record list the user can open from it.

[Read models](dashboard-read-models.md) · [Cache behavior](COMMAND-CENTER-CACHE.md) · [Evidence sources](COMMAND_CENTER_EVIDENCE_SOURCES.md).
