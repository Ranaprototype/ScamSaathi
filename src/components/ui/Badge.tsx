import type { ReactNode } from 'react';
import {
  Check,
  CircleAlert,
  CircleCheck,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Badge classifications.
 *
 * Final risk classifications are limited to: High Risk, Suspicious, Inconclusive,
 * Low Evidence of Risk. The remaining variants are status or source labels used by
 * the Stitch screens and are not risk classifications.
 */
export type BadgeVariant =
  | 'high-risk'
  | 'suspicious'
  | 'inconclusive'
  | 'low-evidence'
  | 'verified-intel'
  | 'community-report'
  | 'unverified'
  | 'under-review'
  | 'corroborated'
  | 'rejected'
  | 'expired'
  | 'neutral';

export type BadgeSize = 'sm' | 'md' | 'lg';

export interface BadgeProps {
  variant: BadgeVariant;
  /** Defaults to the canonical label for the variant. */
  children?: ReactNode;
  size?: BadgeSize;
  /** Overrides the default icon. Pass null to hide the icon. */
  icon?: LucideIcon | null;
  className?: string;
}

interface BadgeConfig {
  label: string;
  tone: string;
  icon?: LucideIcon;
}

const badgeConfig: Record<BadgeVariant, BadgeConfig> = {
  'high-risk': {
    label: 'High Risk',
    tone: 'border-primary/20 bg-primary/10 text-primary',
    icon: ShieldAlert,
  },
  suspicious: {
    label: 'Suspicious',
    tone: 'border-outline bg-primary-container text-on-surface',
    icon: TriangleAlert,
  },
  inconclusive: {
    label: 'Inconclusive',
    tone: 'border-dashed border-outline bg-surface text-on-surface-variant',
    icon: CircleAlert,
  },
  'low-evidence': {
    label: 'Low Evidence of Risk',
    tone: 'border-outline bg-surface-elevated text-on-surface',
    icon: Check,
  },
  'verified-intel': {
    label: 'Verified Intel',
    tone: 'border-outline bg-success-container text-on-success-container',
    icon: ShieldCheck,
  },
  'community-report': {
    label: 'Community Report',
    tone: 'border-outline bg-warning-container text-on-warning-container',
    icon: Users,
  },
  unverified: {
    label: 'Unverified',
    tone: 'border-dashed border-outline bg-surface text-on-surface-variant',
    icon: TriangleAlert,
  },
  'under-review': {
    label: 'Under Review',
    tone: 'border-outline bg-primary-container text-on-surface',
    icon: undefined,
  },
  corroborated: {
    label: 'Corroborated',
    tone: 'border-primary/20 bg-primary/10 text-primary',
    icon: CircleCheck,
  },
  rejected: {
    label: 'Rejected',
    tone: 'border-outline bg-surface-elevated text-on-surface-variant',
    icon: undefined,
  },
  expired: {
    label: 'Expired',
    tone: 'border-dashed border-outline bg-surface text-on-surface-variant',
    icon: undefined,
  },
  neutral: {
    label: 'Status',
    tone: 'border-outline bg-surface-elevated text-on-surface',
    icon: undefined,
  },
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'gap-gutter-xs px-gutter-sm py-gutter-xs text-label-sm',
  md: 'gap-1 px-2.5 py-0.5 text-label-sm',
  lg: 'gap-1.5 px-3 py-1 text-label-md',
};

const iconSizeClasses: Record<BadgeSize, string> = {
  sm: 'h-3.5 w-3.5',
  md: 'h-3.5 w-3.5',
  lg: 'h-4 w-4',
};

export function Badge({ variant, children, size = 'md', icon, className }: BadgeProps) {
  const config = badgeConfig[variant];
  const Icon = icon === undefined ? config.icon : icon;

  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-sm border font-label',
        sizeClasses[size],
        config.tone,
        className,
      )}
    >
      {Icon ? <Icon className={cn('shrink-0', iconSizeClasses[size])} aria-hidden="true" /> : null}
      <span>{children ?? config.label}</span>
    </span>
  );
}
