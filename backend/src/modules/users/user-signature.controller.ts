import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { CurrentUser } from '@/common/decorator/current-user.decorator';
import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserSignaturesService } from './user-signature.service';
import { CdnGuard } from '@/common/guards/cdn.guard';

@Controller('user-signatures')
export class UserSignatureController {
  constructor(private readonly signatureService: UserSignaturesService) {}

  @RequirePermission('user-signatures:upload')
  @Post()
  @UseInterceptors(FileInterceptor('signature'))
  async uploadSignature(
    @UploadedFile() file: Express.Multer.File,
    @Body('userId') userId: string,
  ) {
    if (!file) {
      throw new BadRequestException('Signature file is required');
    }

    if (!userId) {
      throw new BadRequestException('User ID is required');
    }

    return this.signatureService.createOrUpdate(
      userId,
      file,
      userId, // createdBy/updatedBy
    );
  }

  @RequirePermission('user-signatures:read')
  @Get(':userId')
  async getSignature(
    @Param('userId') userId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    if (userId !== user.id) {
      throw new ForbiddenException(
        'You can only read your own saved signature',
      );
    }
    return this.signatureService.findByUserId(user.id);
  }

  @RequirePermission('user-signatures:delete')
  @Delete(':userId')
  @UseGuards(CdnGuard)
  async deleteSignature(@Param('userId') userId: string) {
    await this.signatureService.remove(userId);
    return { message: 'Signature deleted successfully' };
  }
}
