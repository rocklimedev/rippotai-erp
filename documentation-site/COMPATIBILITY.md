# Documentation compatibility

The portal reads 92 Markdown pages in 13 top-level folders. Docusaurus uses Markdown for `.md` and MDX for future `.mdx` pages. Existing heading text, code fences, tables, and lists are retained. The Mermaid block in `platform/Architecture_Notes.md` renders as a diagram.

Folder names and nested navigation come from the source tree. The root README renders at `/overview/`. The Search README renders at `/search/overview/`, leaving `/search/` available for search results. The site normalizes other article slugs to lowercase hyphenated paths.

## Attachments and source files

- Four existing PDFs are served byte-for-byte under `/resources/` and linked on the Resources page.
- `projects/planner-browser-qa.cjs` and `projects/planner-template-extract.py` are linked to the source repository. They are executable QA utilities and stay outside the static publication.
- Markdown links to existing source files outside the documentation tree resolve to the repository's `main` branch. Their visibility follows GitHub repository access.

## Link migration

The build resolves relative links to the corresponding public documentation route. It also recognizes legacy parent-relative links in the root README left behind during the previous folder migration. The tracked Markdown and PDF source files remain in place.

| Source | Link target | Resolution |
| --- | --- | --- |
| `README.md` | `templates` | The original template directory is absent. Confirm its intended successor. |
| `README.md` | `updatefd_documentation/README.md` | Opens the implementation guide section of the overview. |
| `documents/documents-and-approvals.md` | `../templates` | The original template directory is absent. Confirm its intended successor. |

Unavailable targets render with an explicit “link unavailable” label. The generated `.generated/compatibility.json` records source paths, line numbers and applied remaps. Production verification also records unresolved heading anchors, if any, in `.generated/verification.json`.

## Search and update dates

EasyOps Local Search builds a static index across document titles, headings, and body content. The keyboard-accessible widget displays matching snippets and highlights terms on the destination page. PDF contents and source utilities are accessible from Resources. Indexing is limited to rendered Markdown and MDX guides.

The homepage uses Git commit dates for recently updated guides. It omits the section when the current source paths have no available commit history, such as an uncommitted folder move or a source archive.
