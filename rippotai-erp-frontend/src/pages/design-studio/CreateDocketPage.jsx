import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useGetDrawingsQuery } from '@/api/documents/drawing.api';
import { useGetProjectOptionsQuery } from '@/api/projects/project.api';
import { asList, useFlowTypes } from '@/components/projects/upload-docs/uploadDocs';
import { usePermission } from '@/hooks/use-permission';
import DrawingDocketWorkspace from './DrawingDocketWorkspace';
import './drawings.css';

const DRAWING_UPLOAD = {
  name: 'Drawing',
  target: 'DRAWING',
  allDrawingCategories: true,
};

export default function CreateDocketPage() {
  const nav = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const projectId = params.get('project') || '';
  const [uploadOpen, setUploadOpen] = useState(false);
  const canUpload = usePermission('drawings', 'create');
  const { data: projectData } = useGetProjectOptionsQuery();
  const { types, isError: categoriesError } = useFlowTypes(DRAWING_UPLOAD);
  const { currentData: drawings, isError: drawingsError } = useGetDrawingsQuery(
    { projectId },
    { skip: !projectId },
  );
  const docketDrawings = useMemo(
    () => drawings?.filter((drawing) => drawing.documentType?.targetType === 'DRAWING'),
    [drawings],
  );

  const originalSearch =
    location.state?.uploadProjectId === projectId ? location.state?.uploadSearch : '';
  const uploadParams = new URLSearchParams(originalSearch);
  if (projectId) uploadParams.set('project', projectId);
  const uploadHref = `/design-studio/upload${uploadParams.size ? `?${uploadParams}` : ''}`;

  return (
    <DrawingDocketWorkspace
      key={projectId}
      projectId={projectId}
      projects={asList(projectData)}
      onProjectChange={(id) => {
        if (id !== projectId)
          setParams(id ? { project: id } : {}, { replace: true, state: location.state });
      }}
      drawings={docketDrawings}
      drawingsError={drawingsError}
      types={types}
      categoriesError={categoriesError}
      canUpload={canUpload}
      uploadOpen={uploadOpen && canUpload}
      setUploadOpen={setUploadOpen}
      uploadConfig={DRAWING_UPLOAD}
      onBack={() => nav(uploadHref)}
      onQueue={(file) => nav(uploadHref, { replace: true, state: { docketFile: file } })}
    />
  );
}
