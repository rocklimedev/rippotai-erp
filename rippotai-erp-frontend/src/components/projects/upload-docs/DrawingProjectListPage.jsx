import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, CloudUpload, Download, FolderOpen, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useGetDrawingsQuery } from '@/api/documents/drawing.api';
import { Button, Card, EmptyState, Page, PageHeader, SearchInput } from '@/components/inos';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { UPLOAD_DOCUMENTS } from '@/config/projectDocuments';
import { WORKING_DRAWINGS_PHASE } from '@/pages/design-studio/drawingUtils';
import { drawingProjectProgress } from './drawing-project-progress';
import UploadDocModal from './UploadDocModal';
import { asList, saveBlob, useFlowTypes, useProjectsList, useUploadRows } from './uploadDocs';
import '@/components/doc-list/doc-list.css';

const EMPTY_DRAWINGS = [];

function DrawingProjectActions({ phaseCode, project, stats, working, registerHref, onUpload }) {
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function download() {
    setBusy(true);
    try {
      const params = new URLSearchParams({ projectId: project.id, phaseCode });
      if (working) params.set('construction', '1');
      const docketName = working ? 'For Construction Docket' : 'Drawing Docket';
      await saveBlob(`/drawings/docket?${params}`, `${project.name} - ${docketName}.pdf`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" className="dl-review__btn" aria-label={`Actions for ${project.name}`} aria-busy={busy}>
          Actions
          {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <ChevronDown size={14} aria-hidden />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[210px]" onClick={(event) => event.stopPropagation()}>
        <DropdownMenuItem onSelect={onUpload}>
          <CloudUpload size={16} /> Upload
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={download}
          disabled={busy || (working ? !stats?.canDownloadIssued : !stats?.canDownload)}
        >
          <Download size={16} /> {busy ? 'Downloading…' : 'Download Docket'}
        </DropdownMenuItem>
        {working && stats?.issued > 0 && (
          <DropdownMenuItem onSelect={() => navigate(`${registerHref}&set=construction`)}>
            <FolderOpen size={16} /> For Construction Set
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function DrawingProjectListPage({ docKey }) {
  const cfg = UPLOAD_DOCUMENTS[docKey];
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [uploadProject, setUploadProject] = useState(null);
  const { projects, isLoading: loadingProjects, isError: projectsError } = useProjectsList();
  const { types, allTypes, isLoading: loadingTypes, isError: typesError } = useFlowTypes(cfg);
  const drawings = useGetDrawingsQuery({});
  const working = cfg.phaseCode === WORKING_DRAWINGS_PHASE;
  const records = useMemo(
    () => (drawings.currentData ? asList(drawings.currentData) : EMPTY_DRAWINGS),
    [drawings.currentData],
  );
  const statsByProject = useMemo(
    () => drawingProjectProgress(records, types, cfg.phaseCode, allTypes),
    [allTypes, cfg.phaseCode, records, types],
  );

  const query = search.trim().toLowerCase();
  const visibleProjects = projects
    .filter((project) =>
      String(project.name || '')
        .toLowerCase()
        .includes(query),
    )
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const loading = loadingProjects || loadingTypes || drawings.isLoading;

  return (
    <Page>
      <PageHeader
        title={cfg.name}
        actions={
          <Button icon={CloudUpload} variant="primary" onClick={() => setUploadProject({})}>
            Upload
          </Button>
        }
      />
      <div className="ds-filters">
        <SearchInput value={search} onChange={setSearch} placeholder="Search projects…" />
      </div>
      {loading ? (
        <Card>
          <p role="status">Loading projects and drawing totals…</p>
        </Card>
      ) : projectsError || drawings.isError ? (
        <Card>
          <EmptyState title="Could Not Load Project Drawing Totals" />
        </Card>
      ) : !visibleProjects.length ? (
        <Card>
          <EmptyState
            icon={FolderOpen}
            title={query ? 'No Projects Match Your Search' : 'No Projects Found'}
          />
        </Card>
      ) : (
        <Card flush>
          <div className="inos-table-wrap inos-table-wrap--stacked">
            <table className="inos-table dl-table inos-table--stacked">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">{working ? 'Drawings' : 'Drawings Uploaded'}</th>
                  <th scope="col">{working ? 'Categories' : 'Categories with Uploads'}</th>
                  {working && <th scope="col">Issued to Construction</th>}
                  <th scope="col" className="dl-col-review">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProjects.map((project) => {
                  const stats = statsByProject.get(project.id);
                  const registerParams = new URLSearchParams({
                    project: project.id,
                    phase: cfg.phaseCode,
                  });
                  const registerHref = `/design/dock?${registerParams}`;
                  return (
                    <tr
                      key={project.id}
                      className="is-clickable"
                      onClick={(event) => {
                        if (!event.target.closest('a, button, [role="menu"]')) navigate(registerHref);
                      }}
                    >
                      <td className="dl-name inos-table__record">
                        <strong>
                          <Link to={registerHref}>{project.name}</Link>
                        </strong>
                      </td>
                      <td data-column-label={working ? 'Drawings' : 'Drawings Uploaded'}>{stats?.uploaded ?? 0}</td>
                      <td data-column-label={working ? 'Categories' : 'Categories with Uploads'}>
                        {typesError
                          ? 'Unavailable'
                          : types.length
                            ? `${stats?.covered.size ?? 0} of ${types.length}`
                            : 'No checklist configured'}
                      </td>
                      {working && (
                        <td data-column-label="Issued to Construction">
                          {typesError
                            ? 'Unavailable'
                            : types.length
                              ? `${stats?.issuedCategories.size ?? 0} of ${types.length}`
                              : 'No checklist configured'}
                        </td>
                      )}
                      <td className="dl-col-review inos-table__actions">
                        <div className="dl-review-cell">
                          <DrawingProjectActions
                            phaseCode={cfg.phaseCode}
                            project={project}
                            stats={stats}
                            working={working}
                            registerHref={registerHref}
                            onUpload={() => setUploadProject(project)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {uploadProject && (
        <ProjectDrawingUpload
          cfg={cfg}
          project={uploadProject}
          onClose={() => setUploadProject(null)}
        />
      )}
    </Page>
  );
}

function ProjectDrawingUpload({ cfg, project, onClose }) {
  const { rows, types } = useUploadRows(cfg, project.id);
  return (
    <UploadDocModal cfg={cfg} types={types} rows={rows} projectId={project.id} onClose={onClose} />
  );
}
