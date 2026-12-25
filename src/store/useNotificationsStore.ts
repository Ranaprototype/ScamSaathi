import { create } from 'zustand';

export interface DemoNotification {
  id: string;
  title: string;
  body: string;
  timeAgo: string;
  read: boolean;
}

/**
 * Synthetic demo notification feed for the shell.
 * No server data or live alerts are used in Phase 03.
 */
export const initialDemoNotifications: DemoNotification[] = [
  {
    id: 'demo-notification-1',
    title: 'Verified Intel Match',
    body: 'Demo case INV-2026-0418 matched a known phishing pattern in the synthetic feed.',
    timeAgo: '12m ago',
    read: false,
  },
  {
    id: 'demo-notification-2',
    title: 'Community Cluster',
    body: 'Unverified courier-fee SMS pattern flagged in the demonstration queue.',
    timeAgo: '1h ago',
    read: false,
  },
  {
    id: 'demo-notification-3',
    title: 'Scam Alert Digest',
    body: 'The synthetic demo alert digest for this workspace is ready to review.',
    timeAgo: '3h ago',
    read: false,
  },
];

interface NotificationsState {
  notifications: DemoNotification[];
  markRead: (id: string) => void;
}

export const useNotificationsStore = create<NotificationsState>((set) => ({
  notifications: initialDemoNotifications,
  markRead: (id) =>
    set((state) => ({
      notifications: state.notifications.map((notification) =>
        notification.id === id ? { ...notification, read: true } : notification,
      ),
    })),
}));
