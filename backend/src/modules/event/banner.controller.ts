import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiAuth, ResponseMessage } from '../../decorators';
import { AuthGuard } from '../../guards/user.guard';
import { BannerService, MAX_BANNER_SIZE } from './banner.service';
import type { UploadedBanner } from './banner.service';

@ApiTags('Events')
@ApiAuth()
@Controller('event/banner')
export class BannerController {
  constructor(private readonly bannerService: BannerService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AuthGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_BANNER_SIZE } }),
  )
  @ApiOperation({
    summary: 'Upload event banner',
    description:
      'Uploads a PNG, JPG, WEBP or GIF image (max 5 MB) and returns its URL, to be set as bannerUrl of an event.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ResponseMessage('Banner uploaded successfully')
  async upload(@UploadedFile() file?: UploadedBanner) {
    return this.bannerService.save(file);
  }
}
