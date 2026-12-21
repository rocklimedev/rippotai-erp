# Integrations and realtime

[Upload selected ERP videos to one YouTube channel](youtube-video-upload.md)

The ERP keeps its own project, task and calendar records. Provider connections extend selected workflows into external systems, while staff still work from the ERP record and its permissions. OAuth setup and operational access are handled per provider. The connection settings and token lifecycle are part of each integration’s setup.

Zoho modules cover Bigin CRM, Calendar, Cliq and connected collaboration features. Calendar and task synchronization links ERP work with provider records. Reminder mirroring tracks an ERP-originated reminder so a later edit or cancellation can update the corresponding external event. Google exposes calendar and task operations, and the Microsoft integration exposes OneDrive operations.

Inside ERP, activity logs provide a record of changes and notifications surface events to their recipients. Socket.IO delivers live updates, with Redis supporting delivery across processes. A sync or notification change should be checked on both ends. Update an already-linked record, retry delivery, and confirm whether the integration updates the existing item or creates a new one.

[Zoho task and calendar sync](zoho-task-calendar-sync.md) · [Reminder mirroring](Zoho%20reminder%20mirror.md) · [Activity and notifications](engagement.md).
