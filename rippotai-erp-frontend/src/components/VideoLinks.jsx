import { cleanLinks, validLink } from '@/lib/video-links';

export function VideoLinks({ links }) {
  return cleanLinks(links)
    .filter(validLink)
    .map((link, index) => (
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
    ));
}

export function VideoLinksField({ links, onChange }) {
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
      <VideoLinks links={links} />
    </div>
  );
}
