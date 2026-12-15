import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';

export interface UploadedBanner {
  buffer: Buffer;
  size: number;
}

export const MAX_BANNER_SIZE = 5 * 1024 * 1024;

const SIGNATURES: { ext: string; test: (b: Buffer) => boolean }[] = [
  {
    ext: 'png',
    test: (b) =>
      b.length > 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47,
  },
  {
    ext: 'jpg',
    test: (b) =>
      b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    ext: 'gif',
    test: (b) => b.length > 6 && b.subarray(0, 4).toString('ascii') === 'GIF8',
  },
  {
    ext: 'webp',
    test: (b) =>
      b.length > 12 &&
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

@Injectable()
export class BannerService {
  private readonly uploadDir = join(process.cwd(), 'public', 'uploads');

  constructor(private readonly configService: ConfigService) {}

  /**
   * Stores an uploaded image and returns its public URL.
   * The type is detected from the file signature, never from the client-provided name/mime.
   */
  async save(file?: UploadedBanner): Promise<{ url: string }> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Banner image file is required');
    }
    if (file.size > MAX_BANNER_SIZE) {
      throw new BadRequestException('Banner image must not exceed 5 MB');
    }

    const detected = SIGNATURES.find((s) => s.test(file.buffer));
    if (!detected) {
      throw new BadRequestException(
        'Unsupported image type. Use PNG, JPG, WEBP or GIF',
      );
    }

    await mkdir(this.uploadDir, { recursive: true });
    const fileName = `${randomUUID()}.${detected.ext}`;
    await writeFile(join(this.uploadDir, fileName), file.buffer);

    const baseUrl = (this.configService.get<string>('BASE_URL') ?? '').replace(
      /\/+$/,
      '',
    );
    return { url: `${baseUrl}/public/uploads/${fileName}` };
  }
}
