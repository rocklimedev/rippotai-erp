import { cleanLinks, validLink, youtubeEmbedUrl } from '@/lib/video-links';

export function VideoLinks({ links, embed = false }) {
  return cleanLinks(links)
    .filter(validLink)
    .map((link, index) => {
      const src = embed && youtubeEmbedUrl(link);
      if (src) return (
        <figure key={src + index} className="my-3 w-full min-w-[240px] max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white">
          <iframe
            className="block aspect-video min-h-[200px] w-full bg-black print:hidden"
            src={src}
            title={`Site video ${index + 1} on YouTube`}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
          <figcaption className="whitespace-normal px-3 py-2 text-xs leading-5 text-slate-600">
            <a href={link} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-700 underline">
              Open video {index + 1} on YouTube
            </a>
            <p>For private videos, sign in with a Google account that has access.</p>
          </figcaption>
        </figure>
      );
      return (
      <a
        key={index}
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: 'block',
          color: '#1259aa',
          textDecoration: 'underline',
        }}
      >
        Watch Video {index + 1}
      </a>
      );
    });
}

export function VideoLinksField({ links, onChange, embed = false }) {
  const invalid = cleanLinks(links).some((link) => !validLink(link));
  return (
    <div style={{ gridColumn: '1 / -1', marginBlock: 12 }}>
      <label>
        Video Links (One URL per Line)
        <textarea
          rows={3}
          placeholder="https://…"
          value={(links || []).join('\n')}
          style={{
            display: 'block',
            width: '100%',
            padding: 10,
            border: '1px solid #bbc7c4',
            borderRadius: 8,
          }}
          onChange={(event) => onChange(event.target.value.split('\n'))}
        />
      </label>
      {invalid && (
        <p role="alert">Enter a full https:// or http:// link on each line.</p>
      )}
      <VideoLinks links={links} embed={embed} />
    </div>
  );
}
