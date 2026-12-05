import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import SftpClient from 'ssh2-sftp-client';
import * as path from 'path';
import { createHash, randomUUID } from 'crypto';
import { validateStorageKey } from './file-access';
import { createReadStream } from 'fs';
import { pipeline } from 'stream/promises';
import type { Writable } from 'stream';
import { streamSftpFile } from './sftp-stream';

export function projectArchiveRoot(): string | undefined {
  const share = process.env.NAS_PROJECT_FILES_PATH?.trim() ?? '';
  const allowedShares =
    process.env.NODE_ENV === 'production'
      ? ['RIPPTOAI_INOS', 'RIPPOTAI_INOS']
      : ['ROCKLIME_DEV'];
  if (
    !path.posix.isAbsolute(share) ||
    !allowedShares.includes(path.posix.basename(share)) ||
    share.split('/').includes('..') ||
    share.includes('\\')
  )
    return undefined;
  return path.posix.normalize(share);
}

@Injectable()
export class NasService {
  enabled() {
    return process.env.NAS_ENABLED === 'true';
  }

  private config() {
    const root = process.env.NAS_UPLOAD_PATH || '';
    const port = Number(process.env.NAS_PORT || 22);
    const threshold = Number(process.env.NAS_MIN_FILE_SIZE_MB || 50);
    const fingerprint = process.env.NAS_HOST_KEY_SHA256 || '';
    if (
      !process.env.NAS_HOST ||
      !process.env.NAS_USERNAME ||
      !process.env.NAS_PASSWORD ||
      !path.posix.isAbsolute(root) ||
      path.posix.normalize(root) === '/' ||
      root.split('/').includes('..') ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535 ||
      !Number.isFinite(threshold) ||
      threshold <= 0 ||
      !/^[a-fA-F0-9]{64}$/.test(fingerprint)
    ) {
      throw new ServiceUnavailableException(
        'NAS configuration is incomplete or invalid',
      );
    }
    return { root: path.posix.normalize(root), port, threshold, fingerprint };
  }

  shouldStore(size: number) {
    return this.enabled() && size >= this.config().threshold * 1024 * 1024;
  }

  private async withClient<T>(
    operation: (client: SftpClient, root: string) => Promise<T>,
  ) {
    // Reads remain available when new NAS uploads are disabled.
    const config = this.config();
    const client = new SftpClient();
    try {
      await client.connect({
        host: process.env.NAS_HOST!,
        port: config.port,
        username: process.env.NAS_USERNAME!,
        password: process.env.NAS_PASSWORD!,
        readyTimeout: 10000,
        retries: 0,
        hostHash: 'sha256',
        hostVerifier: (hash: string) =>
          hash.toLowerCase() === config.fingerprint.toLowerCase(),
      });
      return await operation(client, config.root);
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  async put(key: string, buffer: Buffer | string) {
    validateStorageKey(key);
    await this.publish(buffer, async (_client, root) => `${root}/${key}`);
  }

  async archiveProjectFile(segments: string[], stagedPath: string) {
    for (const segment of segments) {
      if (
        !segment ||
        segment === '.' ||
        segment === '..' ||
        /[/\\\p{Cc}]/u.test(segment)
      ) {
        throw new ServiceUnavailableException('Invalid project archive path');
      }
    }
    const share = projectArchiveRoot();
    if (!share) {
      throw new ServiceUnavailableException(
        'NAS_PROJECT_FILES_PATH must point to the project archive share',
      );
    }
    await this.publish(
      stagedPath,
      async (client) => {
        const info = await client.stat(share);
        if (!info.isDirectory)
          throw new Error('Project file share is unavailable');
        const destination = path.posix.join(share, ...segments);
        await client.mkdir(path.posix.dirname(destination), true);
        return destination;
      },
      '640',
    );
  }

  private async publish(
    buffer: Buffer | string,
    resolveDestination: (client: SftpClient, root: string) => Promise<string>,
    mode = '600',
  ) {
    await this.withClient(async (client, root) => {
      const destination = await resolveDestination(client, root);
      // The shared folder must be provisioned by an administrator first.
      const temporary = `${path.posix.dirname(destination)}/.upload-${randomUUID()}`;
      try {
        await client.put(buffer, temporary);
        await client.chmod(temporary, mode);
        if (typeof buffer === 'string') {
          const sourceHash = createHash('sha256');
          await pipeline(createReadStream(buffer), sourceHash);
          const remoteHash = createHash('sha256');
          await streamSftpFile(client, temporary, remoteHash);
          if (sourceHash.digest('hex') !== remoteHash.digest('hex'))
            throw new Error('NAS copy verification failed');
        } else {
          const copy = await client.get(temporary);
          if (
            !Buffer.isBuffer(copy) ||
            createHash('sha256').update(copy).digest('hex') !==
              createHash('sha256').update(buffer).digest('hex')
          ) {
            throw new Error('NAS copy verification failed');
          }
        }
        // Replace atomically on retry; never serve a partially transferred final key.
        await client.posixRename(temporary, destination);
      } finally {
        await client.delete(temporary).catch(() => undefined);
      }
    });
  }

  async get(key: string): Promise<Buffer> {
    validateStorageKey(key);
    return this.withClient(async (client, root) => {
      const data = await client.get(`${root}/${key}`);
      if (!Buffer.isBuffer(data)) throw new Error('Unsupported NAS response');
      return data;
    });
  }

  async streamTo(key: string, destination: Writable): Promise<void> {
    validateStorageKey(key);
    await this.withClient(async (client, root) => {
      await client.stat(`${root}/${key}`);
      await streamSftpFile(client, `${root}/${key}`, destination);
    });
  }

  async delete(key: string) {
    validateStorageKey(key);
    await this.withClient(async (client, root) => {
      try {
        await client.delete(`${root}/${key}`);
      } catch (error) {
        if (
          (error as { code?: string | number }).code !== 2 &&
          (error as { code?: string | number }).code !== 'ENOENT'
        )
          throw error;
      }
    });
  }

  async status() {
    const checkedAt = new Date().toISOString();
    if (!this.enabled())
      return {
        connected: false,
        status: 'disabled',
        checkedAt,
        reason:
          'NAS_ENABLED must be true in the running backend environment. Restart the backend after changing it.',
      };
    try {
      this.config();
    } catch {
      return { connected: false, status: 'not_configured', checkedAt };
    }
    try {
      await this.withClient(async (client, root) => {
        const info = await client.stat(root);
        if (!info.isDirectory) throw new Error('NAS path is not a directory');
      });
      return {
        connected: true,
        status: 'connected',
        checkedAt,
        check: 'directory_access',
      };
    } catch {
      // Do not expose server addresses, account names or library errors.
      return { connected: false, status: 'unavailable', checkedAt };
    }
  }
}
