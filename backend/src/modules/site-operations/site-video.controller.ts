import type { CanActivate, ExecutionContext } from '@nestjs/common';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Post,
  Req,
  ServiceUnavailableException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createHash } from 'node:crypto';
import { createReadStream, openAsBlob } from 'node:fs';
import { open, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { isUUID } from 'class-validator';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { JwtAuthGuard } from '@/common/guards/jwt-auth-guard';
import { DailySiteReport } from './models/daily-site-report.model';
import { AdminDailyLog } from './models/admin-daily-log.model';
import { AdminDailyReport } from './models/admin-daily-report.model';

const multipart = FileInterceptor('file', {
  dest: tmpdir(),
  limits: { files: 1, fileSize: 100 * 1024 * 1024, fields: 4, fieldSize: 1024 },
});
const api = 'https://www.googleapis.com/youtube/v3/';
function serverConfig() {
  const {
    YOUTUBE_CLIENT_ID: client_id,
    YOUTUBE_CLIENT_SECRET: client_secret,
    YOUTUBE_REFRESH_TOKEN: refresh_token,
    YOUTUBE_CHANNEL_ID: channel,
  } = process.env;
  if (!client_id || !client_secret || !refresh_token || !channel)
    throw new ServiceUnavailableException('YouTube is not connected.');
  return { channel, client_id, client_secret, refresh_token };
}
export class YoutubeUploadGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const permissions = context.switchToHttp().getRequest().user?.permissions;
    if (
      !Array.isArray(permissions) ||
      !permissions.includes('youtube:upload')
    ) {
      throw new ForbiddenException('Missing permission "youtube:upload"');
    }
    return true;
  }
}
async function verifyChannel({
  channel,
  ...credentials
}: ReturnType<typeof serverConfig>) {
  const auth = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ ...credentials, grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(15000),
  });
  if (!auth.ok)
    throw new BadGatewayException('Reconnect YouTube before uploading.');
  const { access_token } = (await auth.json()) as any;
  if (!access_token)
    throw new BadGatewayException('Missing YouTube authorization.');
  const headers = { Authorization: 'Bearer ' + access_token };
  const res = await fetch(api + 'channels?part=id,snippet&mine=true', {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok)
    throw new BadGatewayException('Cannot verify the YouTube channel.');
  const { items, nextPageToken } = (await res.json()) as any;
  if (nextPageToken || items?.length !== 1 || items[0].id !== channel)
    throw new ForbiddenException('YouTube channel mismatch. Upload blocked.');
  return { headers, channel, title: items[0].snippet.title };
}

async function fingerprint(file: Express.Multer.File) {
  if (!file?.size) throw new BadRequestException('Select an MP4 video.');
  const handle = await open(file.path, 'r');
  const head = Buffer.alloc(32);
  try {
    await handle.read(head, 0, 32, 0);
  } finally {
    await handle.close();
  }
  if (
    head.toString('ascii', 4, 8) !== 'ftyp' ||
    !['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'M4V ', 'qt  ', 'iso6'].includes(
      head.toString('ascii', 8, 12),
    )
  )
    throw new BadRequestException('Use an MP4 or MOV file.');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file.path)) hash.update(chunk);
  return hash.digest('hex');
}

@UseGuards(JwtAuthGuard)
@Controller('site-videos')
export class SiteVideoController {
  constructor(private readonly db: Sequelize) {}
  @Get('status')
  @RequirePermission('settings:read')
  async status() {
    try {
      const { title, channel } = await verifyChannel(serverConfig());
      return { connected: true, status: 'connected', title, channel };
    } catch (error) {
      if (error instanceof ServiceUnavailableException)
        return { connected: false, status: 'not_configured' };
      if (error instanceof ForbiddenException)
        return { connected: false, status: 'channel_mismatch' };
      return { connected: false, status: 'unavailable' };
    }
  }
  @Get('reports/channel')
  @UseGuards(YoutubeUploadGuard)
  @RequirePermission('dpr-admin-reports:update')
  reportChannel() {
    return this.channel();
  }
  @Get('logs/channel')
  @UseGuards(YoutubeUploadGuard)
  @RequirePermission('dpr-admin-logs:update')
  logChannel() {
    return this.channel();
  }
  @Get('daily/channel')
  @UseGuards(YoutubeUploadGuard)
  @RequirePermission('site-ops-daily-reports:upload')
  async channel() {
    const { channel, title } = await verifyChannel(serverConfig());
    return { channel, title };
  }
  @Post('daily/:id')
  @UseGuards(YoutubeUploadGuard)
  @RequirePermission('site-ops-daily-reports:upload')
  @UseInterceptors(multipart)
  daily(@Req() req: any, @UploadedFile() file: Express.Multer.File) {
    return this.send(req, file, 'daily', DailySiteReport);
  }
  @Post('reports/:id')
  @UseGuards(YoutubeUploadGuard)
  @RequirePermission('dpr-admin-reports:update')
  @UseInterceptors(multipart)
  reports(@Req() req: any, @UploadedFile() file: Express.Multer.File) {
    return this.send(req, file, 'reports', AdminDailyReport);
  }
  @Post('logs/:id')
  @UseGuards(YoutubeUploadGuard)
  @RequirePermission('dpr-admin-logs:update')
  @UseInterceptors(multipart)
  logs(@Req() req: any, @UploadedFile() file: Express.Multer.File) {
    return this.send(req, file, 'logs', AdminDailyLog);
  }

  private async send(
    req: any,
    file: Express.Multer.File,
    kind: string,
    model:
      | typeof DailySiteReport
      | typeof AdminDailyReport
      | typeof AdminDailyLog,
  ) {
    try {
      const actor = req.user.id,
        id = req.params.id;
      const { channel } = serverConfig();
      const { title, audience } = req.body;
      if (
        !isUUID(id) ||
        req.body.channel !== channel ||
        typeof title !== 'string' ||
        !title.trim() ||
        title.length > 100 ||
        /[<>]/.test(title) ||
        !['yes', 'no'].includes(audience)
      )
        throw new BadRequestException(
          'Confirm the channel, title and audience.',
        );
      const lookup = async (transaction?: import('sequelize').Transaction) => {
        const row = await (model as typeof DailySiteReport).findByPk(id, {
          transaction,
          lock: !!transaction,
        });
        if (!row) throw new NotFoundException('Report no longer available.');
        return row;
      };
      await lookup();
      const digest = await fingerprint(file);
      const { headers } = await verifyChannel(serverConfig());
      const replacements = { channel, digest, kind, id, actor };
      const key = 'channel_id=:channel AND digest=:digest';
      const [existing] = await this.db.query<{
        video_id: string | null;
        record_id: string;
        record_type: string;
      }>('SELECT * FROM youtube_uploads WHERE ' + key, {
        replacements,
        type: QueryTypes.SELECT,
      });
      if (
        existing &&
        (!existing.video_id ||
          existing.record_id !== id ||
          existing.record_type !== kind)
      )
        throw new ConflictException(
          'Video already sent or pending review. Check YouTube Studio before retrying.',
        );
      let video = existing?.video_id;
      if (!video) {
        const start = await fetch(
          'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false',
          {
            method: 'POST',
            headers: {
              ...headers,
              'Content-Type': 'application/json',
              'X-Upload-Content-Length': String(file.size),
              'X-Upload-Content-Type': 'video/mp4',
            },
            body: JSON.stringify({
              snippet: { title: title.trim() },
              status: {
                privacyStatus: 'private',
                selfDeclaredMadeForKids: audience === 'yes',
              },
            }),
            signal: AbortSignal.timeout(20000),
          },
        );
        const location = start.headers.get('location');
        if (
          !start.ok ||
          !location ||
          new URL(location).origin !== 'https://www.googleapis.com'
        )
          throw new BadGatewayException(
            'YouTube refused the upload session. Check permissions and limits.',
          );
        try {
          await this.db.query(
            'INSERT INTO youtube_uploads(channel_id,digest,record_type,record_id,actor) VALUES (:channel,:digest,:kind,:id,:actor)',
            { replacements },
          );
        } catch (error) {
          if (error instanceof UniqueConstraintError)
            throw new ConflictException('Video already queued.');
          throw error;
        }
        const result = await fetch(location, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'video/mp4' },
          body: await openAsBlob(file.path),
          redirect: 'error',
          signal: AbortSignal.timeout(300000),
        });
        if (!result.ok)
          throw new BadGatewayException(
            'Transfer incomplete. Check YouTube Studio before retrying.',
          );
        const data = (await result.json()) as any;
        if (
          !/^[\w-]{11}$/.test(data.id || '') ||
          data.snippet?.channelId !== channel ||
          data.status?.privacyStatus !== 'private' ||
          ['failed', 'rejected'].includes(data.status.uploadStatus)
        )
          throw new BadGatewayException(
            'Unable to confirm private upload. Check YouTube Studio.',
          );
        video = data.id;
        await this.db.query(
          'UPDATE youtube_uploads SET video_id=:video WHERE ' + key,
          { replacements: { ...replacements, video } },
        );
      }
      const url = 'https://www.youtube.com/watch?v=' + video;
      await this.db.transaction(async (t) => {
        const row = await lookup(t);
        const links = row.video_links || [];
        if (!links.includes(url))
          await row.update(
            { video_links: [...links, url] },
            { transaction: t },
          );
      });
      return { url };
    } finally {
      if (file?.path) await unlink(file.path);
    }
  }
}
