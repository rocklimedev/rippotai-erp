import { useNavigate } from 'react-router-dom';
import { Palette } from 'lucide-react';
import { Button } from '@/components/inos';
import UploadDocListPage from './UploadDocListPage';

export default function MaterialPalettePage() {
  const navigate = useNavigate();

  return (
    <UploadDocListPage
      docKey="material-palette"
      actions={
        <Button variant="secondary" icon={Palette} onClick={() => navigate('workspace')}>
          Palette Workspace
        </Button>
      }
    />
  );
}
