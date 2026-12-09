import { Injectable } from '@nestjs/common';

import { NotificationBroadcastService } from '../notification-broadcast.service';
import { NotificationType } from '@/common/enums';
import { User } from '@/modules/users/models/user.model';
@Injectable()
export class NotificationForUserService {
  constructor(
    private readonly notificationBroadcastService: NotificationBroadcastService,
  ) {}

  async notifyUserCreated(user: User, actorId?: string): Promise<void> {
    await this.notificationBroadcastService.broadcast({
      entity_type: 'user',
      entity_id: user.id,
      excludedUserId: actorId,
      type: NotificationType.USER_CREATED,
      title: 'New User Added',
      message: `User "${user.name}" (${user.email}) has been added to the system.`,
    });
  }

  async notifyUserDeactivated(user: User, actorId?: string): Promise<void> {
    await this.notificationBroadcastService.broadcast({
      entity_type: 'user',
      entity_id: user.id,
      excludedUserId: actorId,
      type: NotificationType.USER_DEACTIVATED,
      title: 'User Deactivated',
      message: `User "${user.name}" has been deactivated.`,
    });
  }

  async notifyUserDeleted(
    userName: string,
    email: string,
    actorId?: string,
  ): Promise<void> {
    await this.notificationBroadcastService.broadcast({
      excludedUserId: actorId,
      type: NotificationType.USER_DELETED,
      title: 'User Deleted',
      message: `User "${userName}" (${email}) has been deleted.`,
    });
  }
}
