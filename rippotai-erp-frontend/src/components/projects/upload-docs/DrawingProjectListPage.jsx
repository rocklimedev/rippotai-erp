import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CloudUpload, Download, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';
import { useGetDrawingsQuery } from '@/api/documents/drawing.api';
import { Button, Card, EmptyState, Page, PageHeader, SearchInput } from '@/components/inos';
import { UPLOAD_DOCUMENTS } from '@/config/projectDocuments';
import { drawingPhaseCode } from '@/pages/design-studio/drawingUtils';
import UploadDocModal from './UploadDocModal';
import { saveBlob, useFlowTypes, useProjectsList, useUploadRows } from './uploadDocs';

const EMPTY_DRAWINGS = [];

function DownloadDocketButton({ phaseCode, projectId, projectName, disabled }) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const params = new URLSearchParams({ projectId, phaseCode });
      await saveBlob(`/drawings/docket?${params}`, `${projectName} - Drawing Docket.pdf`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="secondary" size="sm" icon={Download} loading={busy} disabled={disabled || busy} onClick={download}>
      Download docket
    </Button>
  );
}

export default function DrawingProjectListPage({ docKey }) {
  const cfg = UPLOAD_DOCUMENTS[docKey];
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [uploadProject, setUploadProject] = useState(null);
  const { projects, isLoading: loadingProjects, isError: projectsError } = useProjectsList();
  const { types, isLoading: loadingTypes, isError: typesError } = useFlowTypes(cfg);
  const drawings = useGetDrawingsQuery({});
  const records = drawings.data ?? EMPTY_DRAWINGS;

  const statsByProject = useMemo(() => {
    const stats = new Map();
    const checklist = new Set(types.map((type) => type.id));
    for (const drawing of records) {
      if (drawingPhaseCode(drawing) !== cfg.phaseCode) continue;
      const hasStoredFile = drawing.revisions?.some((revision) => revision.storageFilename);
      if (!hasStoredFile && !drawing.revisions?.some((revision) => revision.url)) continue;
      const project = stats.get(drawing.projectId) ?? { uploaded: 0, categories: new Set(), canDownload: false };
      project.uploaded += 1;
      if (checklist.has(drawing.documentTypeId)) project.categories.add(drawing.documentTypeId);
      project.canDownload ||= Boolean(hasStoredFile);
      stats.set(drawing.projectId, project);
    }
    return stats;
  }, [cfg.phaseCode, records, types]);

  const query = search.trim().toLowerCase();
  const visibleProjects = projects
    .filter((project) => String(project.name || '').toLowerCase().includes(query))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const loading = loadingProjects || loadingTypes || drawings.isLoading;

  return (
    <Page>
      <PageHeader
        title={cfg.name}
        actions={<Button icon={CloudUpload} variant="primary" onClick={() => setUploadProject({})}>Upload</Button>}
      />
      <div className="ds-filters">
        <SearchInput value={search} onChange={setSearch} placeholder="Search projects…" />
      </div>
      {loading ? (
        <Card><p role="status">Loading projects and drawing totals…</p></Card>
      ) : projectsError || drawings.isError ? (
        <Card><EmptyState title="Could not load project drawing totals" /></Card>
      ) : !visibleProjects.length ? (
        <Card><EmptyState icon={FolderOpen} title={query ? 'No projects match your search' : 'No projects found'} /></Card>
      ) : (
        <Card flush>
          <div className="inos-table-wrap">
            <table className="inos-table">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">Drawings uploaded</th>
                  <th scope="col">Checklist categories covered</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProjects.map((project) => {
                  const stats = statsByProject.get(project.id);
                  const registerParams = new URLSearchParams({ project: project.id, phase: cfg.phaseCode });
                  const registerHref = `/design/dock?${registerParams}`;
                  return (
                    <tr
                      key={project.id}
                      className="is-clickable"
                      onClick={(event) => {
                        if (!event.target.closest('a, button')) navigate(registerHref);
                      }}
                    >
                      <td><strong><Link to={registerHref}>{project.name}</Link></strong></td>
                      <td>{stats?.uploaded ?? 0}</td>
                      <td>{typesError ? 'Unavailable' : types.length ? `${stats?.categories.size ?? 0} of ${types.length}` : 'No checklist configured'}</td>
                      <td>
                        <div className="ds-filters">
                          <DownloadDocketButton
                            phaseCode={cfg.phaseCode}
                            projectId={project.id}
                            projectName={project.name}
                            disabled={!stats?.canDownload}
                          />
                          <Button icon={CloudUpload} variant="secondary" size="sm" onClick={() => setUploadProject(project)}>Upload</Button>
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
      {uploadProject && <ProjectDrawingUpload cfg={cfg} project={uploadProject} onClose={() => setUploadProject(null)} />}
    </Page>
  );
}

function ProjectDrawingUpload({ cfg, project, onClose }) {
  const { rows, types } = useUploadRows(cfg, project.id);
  return <UploadDocModal cfg={cfg} types={types} rows={rows} projectId={project.id} onClose={onClose} />;
}
