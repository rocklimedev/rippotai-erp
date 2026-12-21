export function youtubeEmbedUrl(link) {
  if (!validLink(link)) return null;
  const url = new URL(link);
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^www\./, '');
  let id;
  if (host === 'youtu.be') {
    id = url.pathname.match(/^\/([\w-]{11})\/?$/)?.[1];
  } else if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    id = url.pathname === '/watch'
      ? url.searchParams.get('v')
      : url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/)?.[1];
  }
  return id && /^[\w-]{11}$/.test(id) ? 'https://www.youtube.com/embed/' + id : null;
}

export function cleanLinks(links) {
  return (links || []).map((link) => link.trim()).filter(Boolean);
}

export function validLink(link) {
  if (!/^https?:\/\/[^\s]+$/i.test(link)) return false;
  try {
    return Boolean(new URL(link).hostname);
  } catch {
    return false;
  }
}
