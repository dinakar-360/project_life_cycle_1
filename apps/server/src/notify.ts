// The bell: saves a notification per person and pushes it to their open screens.
import type { NotificationDTO } from '@cycle360/shared';
import type { Db } from './db.ts';
import type { Notification } from './generated/prisma/client.ts';
import type { LiveHub } from './live.ts';

export interface Note { type: string; title: string; body?: string; jobId?: string | null }

export const toNotificationDTO = (n: Notification): NotificationDTO => ({
  id: n.id, type: n.type, title: n.title, body: n.body, jobId: n.jobId, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString(),
});

export class Notifier {
  constructor(private db: Db, private hub: LiveHub) {}

  async send(userIds: Iterable<string>, note: Note, exceptId?: string) {
    const ids = [...new Set(userIds)].filter((id) => id !== exceptId);
    for (const userId of ids) {
      const n = await this.db.notification.create({ data: { userId, type: note.type, title: note.title, body: note.body ?? '', jobId: note.jobId ?? null } });
      this.hub.to([userId], { type: 'notification.new', notification: toNotificationDTO(n) });
    }
  }

  async staff(role: 'admin' | 'super_admin') {
    const users = await this.db.user.findMany({ where: { role, isActive: true, deletedAt: null }, select: { id: true } });
    return users.map((u) => u.id);
  }
}
