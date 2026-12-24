import { useEffect, useRef, useState } from 'react';
import DrawingPageViewer from './DrawingPageViewer';
import { toast } from 'sonner';
import { Scissors } from 'lucide-react';
import { Button, Card, Field, SelectInput, TextInput } from '@/components/inos';
import { MAX_UPLOAD_BYTES } from '@/lib/upload-feedback';
import { makeRevision, pageImage, releaseRevision } from './drawingDocketPdf';
import { extractPages, pageRanges, parsePages } from './drawingExtraction';

function PageTile({ revision, number, selected, onToggle, onPreview }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true;
    pageImage(revision, number - 1, 360).then(
      (image) => {
        if (active) setUrl(image);
      },
      () => {
        if (active) setUrl(null);
      },
    );
    return () => {
      active = false;
      revision.cache.delete(number - 1 + '@360');
    };
  }, [revision, number]);
  return (
    <div className="ds-preview-tile">
      <button
        type="button"
        onDoubleClick={() => onPreview(true)}
        className="ds-page-tile"
        aria-pressed={selected}
        onClick={onToggle}
      >
        {url ? <img src={url} alt="" /> : <span>{url === null ? 'No preview' : 'Loading…'}</span>}
        <strong>
          {selected && '✓ '}Page {number}
        </strong>
      </button>
      <button type="button" aria-label={'View page ' + number} onClick={() => onPreview(false)}>
        View page
      </button>
    </div>
  );
}

function Docket({ source, types, onAdd, setExtracting }) {
  const [revision, setRevision] = useState(null);
  const [preview, setPreview] = useState(null);
  const beforeClick = useRef('');
  const [offset, setOffset] = useState(0);
  const [range, setRange] = useState('');
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let loaded;
    makeRevision(source.file, 1)
      .then((result) => {
        if (!active) return releaseRevision(result);
        loaded = result;
        setRevision(result);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (loaded) releaseRevision(loaded);
    };
  }, [source.file]);

  if (failed) return <p role="alert">Cannot open this docket. Choose a readable, unlocked PDF.</p>;
  if (!revision) return <p role="status">Reading PDF pages…</p>;
  const count = revision.pages;
  const end = Math.min(offset + 6, count);
  let pages = [];
  let error;
  try {
    pages = parsePages(range, count);
  } catch (e) {
    error = e.message;
  }
  const type = types.find((t) => t.id === category);
  const suggested = type ? type.name + ' · ' + source.title : '';
  async function add() {
    setExtracting(true);
    try {
      const bytes = await extractPages(revision.bytes, pages);
      if (bytes.length > MAX_UPLOAD_BYTES)
        return toast.error('This PDF is too large. Select fewer pages.');
      const name = (title.trim() || suggested).slice(0, 180);
      const file = new File([bytes], name.replace(/[\\/:*?"<>|]/g, '-') + '.pdf', {
        type: 'application/pdf',
      });
      onAdd(source, file, name, type, pageRanges(pages));
      setRange('');
      setTitle('');
      setCategory('');
      toast.success('Added ' + type.name + ' to the upload queue.');
    } catch {
      toast.error('Could not extract these pages. Try an unlocked PDF with fewer pages.');
    } finally {
      setExtracting(false);
    }
  }
  return (
    <>
      <div className="ds-page-nav">
        <strong>
          Pages {offset + 1}–{end} of {count}
        </strong>
        <Button size="sm" disabled={!offset} onClick={() => setOffset(offset - 6)}>
          Previous
        </Button>
        <Button size="sm" disabled={end === count} onClick={() => setOffset(end)}>
          Next
        </Button>
      </div>
      {preview && (
        <DrawingPageViewer source={revision} initialPage={preview} onClose={() => setPreview(null)} />
      )}
      <div className="ds-page-grid">
        {Array.from({ length: end - offset }, (_, i) => {
          const n = offset + i + 1;
          const selected = pages.includes(n);
          return (
            <PageTile
              key={n}
              number={n}
              revision={revision}
              selected={selected}
              onToggle={(event) => {
                if (event.detail > 1) return;
                beforeClick.current = range;
                setRange(pageRanges(selected ? pages.filter((p) => p !== n) : [...pages, n]));
              }}
              onPreview={(doubleClick) => {
                if (doubleClick) setRange(beforeClick.current);
                setPreview(n);
              }}
            />
          );
        })}
      </div>
      <div className="ds-grid2">
        <Field label="Pages" htmlFor="extract-pages" error={error}>
          <TextInput
            id="extract-pages"
            value={range}
            placeholder="1-3, 5, 8"
            onChange={(e) => setRange(e.target.value)}
          />
        </Field>
        <Field label="Drawing Category" htmlFor="extract-category">
          <SelectInput
            id="extract-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Choose category</option>
            {types.map((t) => (
              <option value={t.id} key={t.id}>
                {t.name}
                {t.phaseName && ' · ' + t.phaseName}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      <Field label="Drawing Name" htmlFor="extract-name">
        <TextInput
          id="extract-name"
          value={title}
          maxLength={180}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={suggested || 'Defaults to category and docket name'}
        />
      </Field>
      <Button
        icon={Scissors}
        variant="primary"
        disabled={!type || !pages.length || !!error}
        onClick={add}
      >
        Add {pages.length || ''} {pages.length === 1 ? 'Page' : 'Pages'} to Queue
      </Button>
    </>
  );
}

export default function ExtractPagesCard({ items, types, disabled, ...props }) {
  const [key, setKey] = useState('');
  const sources = items.filter((i) => i.kind === 'pdf' && !i.extractedPages && i.state !== 'done');
  const source = sources.find((i) => i.key === key) || sources[0];
  return (
    <Card
      title="Extract Pages"
      subtitle="Click to select pages. Double-click to preview a drawing before assigning its category."
    >
      {!source ? (
        <p>Add a PDF to the upload queue above to get started.</p>
      ) : (
        <fieldset className="ds-extract" disabled={disabled}>
          <Field label="Source PDF" htmlFor="extract-source">
            <SelectInput id="extract-source" value={source.key} onChange={(e) => setKey(e.target.value)}>
              {sources.map((i) => (
                <option key={i.key} value={i.key}>
                  {i.file.name}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Docket key={source.key} source={source} types={types} {...props} />
          <small>
            Repeat for other categories. Remove the original docket from the queue before uploading if
            you only need the extracted drawings.
          </small>
        </fieldset>
      )}
    </Card>
  );
}
