// "Material Palette" — downloads the project's sample boards as the MATERIAL PALLETE TEMPLATE deck.
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FileImage } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useGetProjectByIdQuery } from '@/api/projects/project.api';
import { OFFSCREEN_STYLE } from '@/components/print-document/commerce';
import { downloadDeckPdf } from '@/components/business-proposal/proposal-deck/deckPdf';
import { acquirePrivateImage } from '@/lib/private-image';
import MaterialPaletteDocument from './MaterialPaletteDocument';

export default function MaterialPaletteButton({
  projectId,
  requirements = [],
  className,
  disabled,
  loadPalette,
}) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [palette, setPalette] = useState(null);
  const { user } = useAuth() || {};
  const { data } = useGetProjectByIdQuery(projectId, { skip: !projectId });
  const project = data?.data || data || {};
  const team = project.team_members || [];
  const lead =
    team.find((t) => /architect/i.test(t.role_label || '') && t.is_primary)?.user?.name ||
    team.find((t) => /architect/i.test(t.role_label || ''))?.user?.name ||
    '';
  const download = async () => {
    if (busy) return;
    setBusy(true);
    const id = 'material-palette';
    toast.loading('Preparing the material palette…', { id });
    const leases = [];
    try {
      if (loadPalette) {
        const saved = await loadPalette();
        const images = Object.fromEntries(
          await Promise.all(
            Object.entries(saved.images).map(async ([key, url]) => {
              const lease = acquirePrivateImage(url);
              leases.push(lease);
              return [key, await lease.promise];
            }),
          ),
        );
        flushSync(() => setPalette({ spaces: saved.spaces, images }));
      } else {
        await new Promise((r) => setTimeout(r, 400));
      }
      const name = String(project.name || 'Project').replace(/[^\w-]+/g, '-');
      await downloadDeckPdf(ref.current, `Material-Palette_${name}.pdf`, {
        title: `Material Palette — ${project.name || ''}`,
      });
      toast.success('Material palette downloaded', { id });
    } catch (e) {
      console.error(e);
      toast.error("Couldn't create the material palette.", { id });
    } finally {
      setPalette(null);
      for (const lease of leases) lease.release();
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={className}
        disabled={disabled || busy || !project.name || (!loadPalette && !requirements.length)}
        onClick={download}
      >
        <FileImage className="h-4 w-4" />
        {busy ? 'Preparing…' : loadPalette ? 'Download PDF' : 'Material Palette'}
      </Button>
      <div style={OFFSCREEN_STYLE} aria-hidden="true">
        {(!loadPalette || palette) && (
          <MaterialPaletteDocument
            ref={ref}
            project={project}
            requirements={requirements}
            {...palette}
            leadArchitect={lead}
            madeBy={user?.name || ''}
          />
        )}
      </div>
    </>
  );
}
