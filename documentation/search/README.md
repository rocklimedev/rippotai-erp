# Search

Global search indexes ERP records in MySQL. It gives staff a single entry point for finding project work across modules. The MySQL cutover introduced the private `erp_search_documents` projection and replaced the earlier Elasticsearch integration described in the historical design notes in this folder.

A domain record remains the source of truth. The index holds a searchable representation so a single query can find several kinds of records. The sync service updates the representation as supported records are created, edited or deleted, and periodic synchronization repairs drift. Opening a result still goes through the owning module and its record policy.

An index match is only the first step in serving a result. Search enforces visibility rules for the requester. Changes to project restrictions or source-module access need validation in both the search results and the record page. For an indexing change, create a record, change a searchable field, then delete it and check what appears at each step for an authorized and a restricted user.

[MySQL rollout and validation](search-mysql-cutover.md) · [Search access rules](search-security.md).
