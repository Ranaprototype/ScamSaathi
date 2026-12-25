import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface BreadcrumbItem {
  label: ReactNode;
  href?: string;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  ariaLabel?: string;
  className?: string;
}

const linkClass =
  'transition-colors duration-state-change hover:text-on-surface max-sm:inline-flex max-sm:min-h-11 max-sm:items-center';

export function Breadcrumbs({ items, ariaLabel = 'Breadcrumb', className }: BreadcrumbsProps) {
  if (items.length === 0) return null;

  return (
    <nav aria-label={ariaLabel} className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 font-label text-label-sm text-on-surface-variant">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;
          const isExternal = Boolean(item.href && /^https?:\/\//.test(item.href));

          return (
            <li key={index} className="inline-flex items-center gap-1.5">
              {index > 0 ? (
                <span aria-hidden="true" className="text-on-surface-variant">
                  /
                </span>
              ) : null}

              {isCurrent ? (
                <span aria-current="page" className="font-medium text-on-surface">
                  {item.label}
                </span>
              ) : item.href ? (
                isExternal ? (
                  <a href={item.href} className={linkClass}>
                    {item.label}
                  </a>
                ) : (
                  <Link to={item.href} className={linkClass}>
                    {item.label}
                  </Link>
                )
              ) : (
                <span>{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
