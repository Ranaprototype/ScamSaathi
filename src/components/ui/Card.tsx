import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type CardVariant = 'default' | 'elevated' | 'interactive';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  variant?: CardVariant;
  padding?: CardPadding;
  children?: ReactNode;
}

const variants: Record<CardVariant, string> = {
  default: 'border border-outline bg-surface',
  elevated: 'border border-outline bg-surface-elevated',
  interactive:
    'border border-outline bg-surface transition-colors duration-state-change hover:bg-surface-elevated',
};

const paddings: Record<CardPadding, string> = {
  none: '',
  sm: 'p-gutter-md',
  md: 'p-4',
  lg: 'p-gutter-xl',
};

export function Card({
  as: Component = 'div',
  variant = 'default',
  padding = 'md',
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Component className={cn('rounded-md', variants[variant], paddings[padding], className)} {...rest}>
      {children}
    </Component>
  );
}
