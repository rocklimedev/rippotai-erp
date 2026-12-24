import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  Download,
  Eye,
  FolderOpen,
  History,
  Pencil,
  Plus,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  Page,
  PageHeader,
  Pill,
  SearchInput,
  StatusPill,
  Toolbar,
} from '@/components/inos';
import { useGetProjectByIdQuery } from '@/api/projects/project.api';
import { useGetBudgetGuidesQuery } from '@/api/documents/budget-guides.api';
import ProjectTemplatesPanel from '@/components/project-templates/ProjectTemplatesPanel';
import ShareDocument from '@/components/record-context/ShareDocument';
import { UPLOAD_DOCUMENTS } from '@/config/projectDocuments';
import { useAccess } from '@/hooks/use-permission';
import { canUseDocumentRoute } from '@/lib/permissions';
import { formatRevision } from '@/lib/format-revision';
import { asList, formatDay, useProjectsList, useUploadRows, viewPathFor } from './uploadDocs';
import ContractTemplateModal from './ContractTemplateModal';
import UploadDocModal from './UploadDocModal';
import RevisionsModal from './RevisionsModal';
import '@/components/projects/projects-ui.css';
import './pre-design.css';

const base = '/design/project-documents';
const guides = '/ledger/budget-guides';
const trail = [
  { label: 'Home', to: '/dashboard' },
  { label: 'Design', to: '/design' },
  { label: 'Project Documents', to: base },
];
const documents = [
  UPLOAD_DOCUMENTS.contract,
  UPLOAD_DOCUMENTS.agreement,
  { key: 'consent', name: 'Consent Form', listPath: '/build/consent-form' },
  { key: 'budget', name: 'Budget Guide', listPath: guides + '/all' },
];

const signedFiles = {
  key: 'signed-files',
  target: 'DOCUMENT',
  typeCodes: [...UPLOAD_DOCUMENTS.contract.typeCodes, ...UPLOAD_DOCUMENTS.agreement.typeCodes],
};

function SignedProjectList(props) {
  const { rows } = useUploadRows(signedFiles);
  const uploaded = new Set(
    rows.filter((row) => row.hasFile).map((row) => row.projectId + '/' + row.typeCode),
  );
  return <ProjectList {...props} uploaded={uploaded} />;
}

function ProjectList({ projects, available, uploaded }) {
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const matches = projects.filter((p) =>
    [p.name, p.client?.name, p.code].join(' ').toLowerCase().includes(term),
  );
  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search projects or clients…" />
      </Toolbar>
      <Card flush>
        {!matches.length && (
          <EmptyState icon={FolderOpen} title={term ? 'No matching projects' : 'No projects'} />
        )}
        {matches.map((project) => (
          <Link key={project.id} to={base + '/' + project.id} className="pd-list-row">
            <div>
              <div className="pd-list-row__name">{project.name}</div>
              {project.client?.name && <div className="pd-list-row__client">{project.client.name}</div>}
            </div>
            <div className="flex flex-wrap gap-2">
              {available.map((doc) => {
                const present = doc.typeCodes?.some((code) => uploaded?.has(project.id + '/' + code));
                return (
                  <Pill key={doc.key} size="sm" dot={false} tone={present ? 'ok' : 'mute'}>
                    {present && <CheckCircle2 size={13} aria-label="Uploaded" />}
                    {doc.name}
                  </Pill>
                );
              })}
            </div>
            <span className="pd-list-row__next">
              Open documents <ArrowRight className="inline" size={15} />
            </span>
          </Link>
        ))}
      </Card>
    </>
  );
}

function DocumentRow({ index, title, hint, status, children, done = false }) {
  return (
    <li className={done ? 'pd-step is-done' : 'pd-step'}>
      <span className="pd-step__marker" aria-hidden>
        {done ? <CheckCircle2 size={16} /> : index + 1}
      </span>
      <div className="min-w-0">
        <div className="pd-step__head">
          <div>
            <div className="pd-step__title">{title}</div>
            <div className="pd-step__hint">{hint}</div>
          </div>
          {status}
        </div>
        <div className="pd-step__actions">{children}</div>
      </div>
    </li>
  );
}

function SignedDocument({ cfg, projectId, index }) {
  const nav = useNavigate();
  const { can, user } = useAccess();
  const [modal, setModal] = useState(null);
  const close = () => setModal(null);
  const { rows, types, error, retry, isLoading } = useUploadRows(cfg, projectId);
  const row = rows[0];
  const view = row && viewPathFor(row, base + '/' + projectId);
  const canUpload = can('documents', 'create') && (!row || can('documents', 'update'));
  return (
    <DocumentRow
      index={index}
      title={cfg.name}
      done={row?.hasFile}
      hint={
        row?.hasFile
          ? formatRevision(row.version) + ' · Updated ' + formatDay(row.updatedAt)
          : 'Download the template and upload the signed ' + cfg.name.toLowerCase() + '.'
      }
      status={
        row ? (
          <StatusPill size="sm" status={row.status} />
        ) : (
          <Pill size="sm">{error ? 'Unavailable' : isLoading ? 'Loading…' : 'Awaiting upload'}</Pill>
        )
      }
    >
      <Button size="sm" icon={Download} onClick={() => setModal('template')}>
        Download Template
      </Button>
      {error ? (
        <Button size="sm" onClick={retry}>
          Retry
        </Button>
      ) : (
        canUpload && (
          <Button
            size="sm"
            variant="primary"
            icon={CloudUpload}
            disabled={isLoading || !types.length}
            onClick={() => setModal('upload')}
          >
            {row ? 'New Revision' : 'Upload'}
          </Button>
        )
      )}
      {row && canUseDocumentRoute(user, view) && (
        <Button size="sm" icon={Eye} onClick={() => nav(view)}>
          View
        </Button>
      )}
      {row && (
        <Button size="sm" icon={History} onClick={() => setModal('history')}>
          Revisions
        </Button>
      )}
      {modal === 'template' && <ContractTemplateModal cfg={cfg} projectId={projectId} onClose={close} />}
      {modal === 'upload' && (
        <UploadDocModal
          cfg={cfg}
          projectId={projectId}
          types={types}
          rows={rows}
          typeId={row?.typeId || types[0]?.id}
          onClose={close}
        />
      )}
      {modal === 'history' && row && <RevisionsModal row={row} versionTerm="Revision" onClose={close} />}
    </DocumentRow>
  );
}

function ConsentForm({ projectId, index }) {
  const { currentData, isError, refetch } = useGetProjectByIdQuery(projectId);
  const project = currentData?.data ?? currentData;
  return (
    <DocumentRow
      index={index}
      title="Consent Form"
      hint="Generate the client consent form from project details."
      status={
        <Pill size="sm" tone="brand">
          Generated on demand
        </Pill>
      }
    >
      {project?.id ? (
        <>
          <ProjectTemplatesPanel project={project} inlineTemplateId="client-consent-form" />
          <ShareDocument type="consent-form" id={projectId} projectId={projectId} />
        </>
      ) : isError ? (
        <Button size="sm" onClick={refetch}>
          Retry project details
        </Button>
      ) : (
        'Loading project details…'
      )}
    </DocumentRow>
  );
}

function BudgetGuide({ projectId, index }) {
  const nav = useNavigate();
  const { user } = useAccess();
  const { currentData, isLoading, isError, refetch } = useGetBudgetGuidesQuery({
    project_id: projectId,
    page: 1,
    limit: 1,
  });
  const latest = asList(currentData)[0];
  const path = latest && guides + '/' + latest.id;
  const query = '?projectId=' + encodeURIComponent(projectId);
  return (
    <DocumentRow
      index={index}
      title="Budget Guide"
      done={!!latest}
      hint={
        latest
          ? [latest.title, formatRevision(latest.revision), formatDay(latest.updated_at)]
              .filter(Boolean)
              .join(' · ')
          : 'Prepare a project budget from the existing guide template.'
      }
      status={
        latest ? (
          <StatusPill size="sm" status={latest.status} />
        ) : (
          <Pill size="sm">{isError ? 'Unavailable' : isLoading ? 'Loading…' : 'No guide yet'}</Pill>
        )
      }
    >
      {isError && (
        <Button size="sm" onClick={refetch}>
          Retry
        </Button>
      )}
      {latest && canUseDocumentRoute(user, path) && (
        <Button size="sm" icon={Eye} onClick={() => nav(path)}>
          View
        </Button>
      )}
      {latest && canUseDocumentRoute(user, path + '/edit') && (
        <Button size="sm" icon={Pencil} onClick={() => nav(path + '/edit')}>
          Edit
        </Button>
      )}
      {canUseDocumentRoute(user, guides + '/new') && (
        <Button size="sm" variant="primary" icon={Plus} onClick={() => nav(guides + '/new' + query)}>
          New Budget Guide
        </Button>
      )}
      {latest && (
        <Button size="sm" onClick={() => nav(guides + '/all' + query)}>
          All guides
        </Button>
      )}
    </DocumentRow>
  );
}

export default function ProjectDocumentsPage() {
  const { projectId } = useParams();
  const { user } = useAccess();
  const { projects, byId, isLoading, isError, refetch } = useProjectsList();
  const project = byId[projectId];
  const available = documents.filter((doc) => canUseDocumentRoute(user, doc.listPath));
  const List = available.some((doc) => doc.typeCodes) ? SignedProjectList : ProjectList;
  return (
    <Page>
      <PageHeader
        title="Project Documents"
        breadcrumbTrail={project ? [...trail, { label: project.name }] : trail}
      />
      {isLoading ? (
        <EmptyState title="Loading projects…" />
      ) : isError ? (
        <EmptyState title="Could not load projects" action={<Button onClick={refetch}>Retry</Button>} />
      ) : !available.length ? (
        <EmptyState title="No accessible documents" />
      ) : !projectId ? (
        <List projects={projects} available={available} />
      ) : !project ? (
        <EmptyState title="Project unavailable" action={<Link to={base}>All projects</Link>} />
      ) : (
        <Card
          flush
          title={project.name}
          subtitle={project.client?.name}
          actions={
            <Link className="text-sm underline" to={base}>
              Change project
            </Link>
          }
        >
          <ol className="pd-steps" key={projectId}>
            {available.map((doc, index) => {
              const Row =
                doc.key === 'consent' ? ConsentForm : doc.key === 'budget' ? BudgetGuide : SignedDocument;
              return <Row key={doc.key} cfg={doc} projectId={projectId} index={index} />;
            })}
          </ol>
        </Card>
      )}
    </Page>
  );
}
