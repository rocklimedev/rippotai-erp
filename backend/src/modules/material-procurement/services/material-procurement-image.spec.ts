import { BadRequestException } from '@nestjs/common';
import { normalizeFileLink, privateFileUrl } from '../../cdn/file-access';
import { resolveFileLinks } from '../../cdn/file-links.interceptor';
import { MaterialProcurementController } from '../controllers/material-procurement.controller';
import { MaterialProcurementService } from './material-procurement.service';

describe('procurement row images', () => {
  it('accepts image content and rejects disguised files', () => {
    const uploadFile = jest.fn();
    const controller = new MaterialProcurementController({} as any, { uploadFile } as any);
    const file = {
      mimetype: 'image/png',
      buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
    } as Express.Multer.File;
    controller.uploadImage(file);
    expect(uploadFile).toHaveBeenCalledWith(
      expect.objectContaining({ originalname: 'item.png' }),
      'procurement',
    );
    expect(() => controller.uploadEditImage({ ...file, buffer: Buffer.from('invalid') })).toThrow(
      BadRequestException,
    );
  });

  it('round-trips private references only for procurement readers', () => {
    const previous = process.env.FILE_ACCESS_SECRET;
    process.env.FILE_ACCESS_SECRET = 'test-only-signing-secret-for-procurement';
    try {
      const url = privateFileUrl('private-procurement-00000000-0000-4000-8000-000000000000.jpg');
      const service = new MaterialProcurementService({} as any, {} as any, {} as any);
      const prepare = (imageUrl?: string) =>
        service['prepareItem']({ serialNo: 1, materialId: 'm', imageUrl }, 'p');
      expect(prepare().imageUrl).toBeNull();
      expect(() => prepare('https://example.org/file.jpg')).toThrow(BadRequestException);
      expect(() => prepare(url.replace('private-procurement-', 'private-snags-'))).toThrow(
        BadRequestException,
      );
      expect(resolveFileLinks(prepare(url), [])).toMatchObject({ imageUrl: null });
      const signed = resolveFileLinks(prepare(url), ['material-procurement:read']) as {
        imageUrl: string;
      };
      expect(signed.imageUrl).toContain('signature=');
      expect(prepare(normalizeFileLink(signed.imageUrl)).imageUrl).toBe(url);
    } finally {
      if (previous === undefined) delete process.env.FILE_ACCESS_SECRET;
      else process.env.FILE_ACCESS_SECRET = previous;
    }
  });
});
