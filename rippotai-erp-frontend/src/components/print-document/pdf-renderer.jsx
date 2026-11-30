import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import ClientBriefLayout from '../brief-document/ClientBriefLayout';
import SiteRecceLayout from '@/pages/site-recce/SiteRecceLayout';
import ScopeOfWorkLayout from '@/pages/scope-of-work/ScopeOfWorkLayout';

async function render(documentLayout) {
  const root = createRoot(document.getElementById('document'));
  flushSync(() => root.render(documentLayout));
  await document.fonts.ready;
  await Promise.all(Array.from(document.images, (image) => image.decode()));
  // Let the shared layout remeasure after fonts and images have settled.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function RecceImage({ src, alt }) {
  return src === 'unavailable'
    ? <span role="img" aria-label={alt}>Image unavailable</span>
    : <img src={src} alt={alt} />;
}

export function clientBrief(brief, people) {
  return render(<ClientBriefLayout brief={brief} people={people} capturing />);
}

export function siteRecce(recce) {
  return render(<SiteRecceLayout recce={recce} Image={RecceImage} capturing />);
}

export function scopeOfWork(sow, { brief, people }) {
  return render(<ScopeOfWorkLayout sow={sow} brief={brief} people={people} capturing />);
}
