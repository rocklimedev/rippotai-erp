import {
  SiteVideoController,
  YoutubeUploadGuard,
} from './site-video.controller';
import { DailySiteReport } from './models/daily-site-report.model';
import { writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const original = process.env;
beforeEach(() => {
  process.env = {
    ...original,
    YOUTUBE_CHANNEL_ID: 'target',
    YOUTUBE_CLIENT_ID: 'id',
    YOUTUBE_CLIENT_SECRET: 'secret',
    YOUTUBE_REFRESH_TOKEN: 'refresh',
  };
});
afterEach(() => {
  process.env = original;
  jest.restoreAllMocks();
});
function google(channel = 'target') {
  return jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(Response.json({ access_token: 'token' }))
    .mockResolvedValueOnce(
      Response.json({
        items: [{ id: channel, snippet: { title: 'Channel' } }],
      }),
    );
}
it.each([
  'daily',
  'reports',
  'logs',
  'channel',
  'reportChannel',
  'logChannel',
] as const)('requires youtube:upload on %s', (name) => {
  const guards = Reflect.getMetadata(
    '__guards__',
    SiteVideoController.prototype[name],
  );
  expect(guards).toContain(YoutubeUploadGuard);
  const permissions = [
    'site-ops-daily-reports:upload',
    'dpr-admin-reports:update',
    'settings:read',
  ];
  const context = {
    switchToHttp: () => ({ getRequest: () => ({ user: { permissions } }) }),
  } as any;
  const guard = new YoutubeUploadGuard();
  expect(() => guard.canActivate(context)).toThrow('youtube:upload');
  permissions.push('youtube:upload');
  expect(guard.canActivate(context)).toBe(true);
});
it('refuses the wrong OAuth channel', async () => {
  const http = google('wrong');
  await expect(new SiteVideoController({} as any).channel()).rejects.toThrow(
    'mismatch',
  );
  expect(http).toHaveBeenCalledTimes(2);
});
it.each([true, false])(
  'handles pending duplicate = %s and cleans the temp file',
  async (duplicate) => {
    const http = google()
      .mockResolvedValueOnce(
        new Response(null, {
          headers: { location: 'https://www.googleapis.com/session' },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          id: 'abcdefghijk',
          snippet: { channelId: 'target' },
          status: { privacyStatus: 'private' },
        }),
      );
    const path = join(tmpdir(), randomUUID());
    await writeFile(path, Buffer.from('0000ftypisom'));
    const row = { video_links: ['https://example.com'], update: jest.fn() };
    jest.spyOn(DailySiteReport, 'findByPk').mockResolvedValue(row as any);
    const db = {
      query: jest.fn().mockResolvedValue(duplicate ? [{ video_id: null }] : []),
      transaction: async (cb) => cb({}),
    };
    const send = new SiteVideoController(db as any).daily(
      {
        params: { id: randomUUID() },
        user: { id: 'employee' },
        body: { channel: 'target', title: 'Site', audience: 'no' },
      },
      { path, size: 12 } as any,
    );
    if (duplicate) {
      await expect(send).rejects.toThrow('pending review');
      expect(http).toHaveBeenCalledTimes(2);
    } else {
      await expect(send).resolves.toEqual({
        url: 'https://www.youtube.com/watch?v=abcdefghijk',
      });
      expect(
        JSON.parse(String(http.mock.calls[2][1]?.body)).status.privacyStatus,
      ).toBe('private');
      expect(row.update).toHaveBeenCalledWith(
        {
          video_links: [
            'https://example.com',
            'https://www.youtube.com/watch?v=abcdefghijk',
          ],
        },
        expect.anything(),
      );
    }
    await expect(access(path)).rejects.toThrow();
  },
);

it('shows only the verified channel to settings readers without enabling uploads', async () => {
  google();
  await expect(new SiteVideoController({} as any).status()).resolves.toEqual({
    connected: true,
    status: 'connected',
    title: 'Channel',
    channel: 'target',
  });
});

it('reports a channel mismatch without revealing the other channel', async () => {
  google('wrong');
  await expect(new SiteVideoController({} as any).status()).resolves.toEqual({
    connected: false,
    status: 'channel_mismatch',
  });
});

it('skips Google when server configuration is missing', async () => {
  delete process.env.YOUTUBE_REFRESH_TOKEN;
  const http = google();
  await expect(new SiteVideoController({} as any).status()).resolves.toEqual({
    connected: false,
    status: 'not_configured',
  });
  expect(http).not.toHaveBeenCalled();
});
