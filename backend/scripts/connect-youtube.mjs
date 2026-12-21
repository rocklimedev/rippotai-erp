import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const {
  YOUTUBE_CLIENT_ID: client_id,
  YOUTUBE_CLIENT_SECRET: client_secret,
  YOUTUBE_CHANNEL_ID: channel,
} = process.env;
if (!client_id || !client_secret || !channel)
  throw Error(
    'Set YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YOUTUBE_CHANNEL_ID.',
  );
const redirect_uri = 'http://127.0.0.1:8765/oauth';
const state = randomBytes(32).toString('hex');
const params = new URLSearchParams({
  client_id,
  redirect_uri,
  state,
  response_type: 'code',
  access_type: 'offline',
  prompt: 'consent',
  scope:
    'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
});
const server = createServer(async (req, res) => {
  const url = new URL(req.url, redirect_uri);
  const code = url.searchParams.get('code');
  if (
    url.pathname !== '/oauth' ||
    url.searchParams.get('state') !== state ||
    !code
  ) {
    res.writeHead(400).end('Invalid callback or consent denied.');
    return;
  }
  server.close();
  clearTimeout(timer);
  res.setHeader('Cache-Control', 'no-store');
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id,
        client_secret,
        redirect_uri,
        code,
        grant_type: 'authorization_code',
      }),
    });
    const grant = await response.json();
    if (!response.ok || !grant.refresh_token) throw Error();
    const result = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=id&mine=true',
      { headers: { Authorization: 'Bearer ' + grant.access_token } },
    );
    const data = await result.json();
    if (
      !result.ok ||
      data.nextPageToken ||
      data.items?.length !== 1 ||
      data.items[0].id !== channel
    )
      throw Error();
    await writeFile(
      new URL('../.env.youtube.local', import.meta.url),
      'YOUTUBE_REFRESH_TOKEN=' + grant.refresh_token + '\n',
      { flag: 'wx', mode: 0o600 },
    );
    res.end('Channel verified. Return to your terminal.');
    console.log(
      'Refresh token saved to backend/.env.youtube.local. Import it into backend secrets and remove the local file.',
    );
  } catch {
    process.exitCode = 1;
    res
      .writeHead(400)
      .end(
        'Setup failed. Check Google credentials, selected channel and whether .env.youtube.local already exists.',
      );
  }
});
const timer = setTimeout(() => server.close(), 300000);
server.listen(8765, '127.0.0.1', () =>
  console.log(
    'Open in your browser: https://accounts.google.com/o/oauth2/v2/auth?' +
      params,
  ),
);
