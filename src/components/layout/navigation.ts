import {
  Bell,
  BellRing,
  ChartColumn,
  History,
  LayoutDashboard,
  LockKeyhole,
  Settings,
  Shield,
  ShieldPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** When true, only an exact path match is active. */
  end?: boolean;
}

/** Primary sidebar navigation. */
export const primaryNavItems: NavItem[] = [
  { label: 'Overview', to: '/overview', icon: LayoutDashboard, end: true },
  { label: 'New Investigation', to: '/investigations/new', icon: ShieldPlus, end: true },
  { label: 'Threat Intelligence', to: '/threat-intelligence', icon: Shield, end: true },
  { label: 'Community Reports', to: '/community-reports', icon: Users },
  { label: 'Scam Alerts', to: '/scam-alerts', icon: BellRing, end: true },
  { label: 'Investigation History', to: '/investigation-history', icon: History, end: true },
  { label: 'Analytics', to: '/analytics', icon: ChartColumn, end: true },
  { label: 'Notifications', to: '/notifications', icon: Bell, end: true },
];

export const secondaryNavItems: NavItem[] = [
  { label: 'Admin Moderation', to: '/admin/moderation', icon: LockKeyhole, end: true },
  { label: 'Settings', to: '/settings', icon: Settings, end: true },
];
