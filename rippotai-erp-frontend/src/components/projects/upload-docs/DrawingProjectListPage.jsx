import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CloudUpload, Download, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';
import { useGetDrawingsQuery } from '@/api/documents/drawing.api';
import { Button, Card, EmptyState, Page, PageHeader, SearchInput } from '@/components/inos';
import { UPLOAD_DOCUMENTS } from '@/config/projectDocuments';
import { WORKING_DRAWINGS_PHASE } from '@/pages/design-studio/drawingUtils';
import { drawingProjectProgress } from './drawing-project-progress';
import UploadDocModal from './UploadDocModal';
import { asList, saveBlob, useFlowTypes, useProjectsList, useUploadRows } from './uploadDocs';

const EMPTY_DRAWINGS = [];

function DownloadDocketButton({ phaseCode, projectId, projectName, disabled, construction }) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const params = new URLSearchParams({ projectId, phaseCode });
      if (construction) params.set('construction', '1');
      const docketName = construction ? 'For Construction Docket' : 'Drawing Docket';
      await saveBlob(`/drawings/docket?${params}`, `${projectName} - ${docketName}.pdf`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      icon={Download}
      loading={busy}
      disabled={disabled || busy}
      onClick={download}
    >
      {construction ? 'Download Docket' : 'Download docket'}
    </Button>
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
          <EmptyState title="Could not load project drawing totals" />
        </Card>
      ) : !visibleProjects.length ? (
        <Card>
          <EmptyState
            icon={FolderOpen}
            title={query ? 'No projects match your search' : 'No projects found'}
          />
        </Card>
      ) : (
        <Card flush>
          <div className="inos-table-wrap">
            <table className="inos-table">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">{working ? 'Drawings' : 'Drawings uploaded'}</th>
                  <th scope="col">{working ? 'Categories' : 'Categories with uploads'}</th>
                  {working && <th scope="col">Issued to Construction</th>}
                  <th scope="col">Actions</th>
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
                        if (!event.target.closest('a, button')) navigate(registerHref);
                      }}
                    >
                      <td>
                        <strong>
                          <Link to={registerHref}>{project.name}</Link>
                        </strong>
                      </td>
                      <td>{stats?.uploaded ?? 0}</td>
                      <td>
                        {typesError
                          ? 'Unavailable'
                          : types.length
                            ? `${stats?.covered.size ?? 0} of ${types.length}`
                            : 'No checklist configured'}
                      </td>
                      {working && (
                        <td>
                          {typesError
                            ? 'Unavailable'
                            : types.length
                              ? `${stats?.issuedCategories.size ?? 0} of ${types.length}`
                              : 'No checklist configured'}
                        </td>
                      )}
                      <td>
                        <div className="ds-filters">
                          <DownloadDocketButton
                            phaseCode={cfg.phaseCode}
                            projectId={project.id}
                            projectName={project.name}
                            construction={working}
                            disabled={working ? !stats?.canDownloadIssued : !stats?.canDownload}
                          />
                          {working && stats?.issued > 0 && (
                            <Link
                              className="inos-btn inos-btn--secondary inos-btn--sm"
                              to={`${registerHref}&set=construction`}
                            >
                              For Construction set
                            </Link>
                          )}
                          <Button
                            icon={CloudUpload}
                            variant="secondary"
                            size="sm"
                            onClick={() => setUploadProject(project)}
                          >
                            Upload
                          </Button>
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
