import { notificationsCopy } from '@/data/demoNotifications';
import type { NotificationCategoryFilter, NotificationStatusFilter } from '@/data/demoNotifications';
import { cn } from '@/lib/cn';

const { filters: filterCopy } = notificationsCopy;

export interface NotificationFilters {
  q: string | null;
  status: NotificationStatusFilter;
  category: NotificationCategoryFilter;
}

export interface NotificationFiltersProps {
  filters: NotificationFilters;
  onChange: (patch: Partial<NotificationFilters>) => void;
  totalCount: number;
  unreadCount: number;
}

/**
 * Search and filter toolbar: search input plus status toggle (All/Unread)
 * and category tabs (All Categories, Investigation updates, Community report updates,
 * Security updates, Account activity, System announcements).
 */
export function NotificationFilters({
  filters,
  onChange,
  totalCount,
  unreadCount,
}: NotificationFiltersProps) {
  return (
    <section aria-label={filterCopy.sectionAriaLabel} className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
      {/* Read Status Toggle */}
      <div className="inline-flex items-center gap-gutter-xs shrink-0" role="group" aria-label="Read status filter">
        <button
          type="button"
          data-status-filter="all"
          className={cn(
            'status-filter-btn px-gutter-md py-1.5 rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change',
            filters.status === 'all'
              ? 'bg-primary text-on-primary border-primary'
              : 'bg-surface-elevated text-on-surface-variant border-outline',
          )}
          onClick={() => onChange({ status: 'all' })}
        >
          {filterCopy.statusLabel} (<span id="count-all" className="tabular-nums">{totalCount}</span>)
        </button>
        <button
          type="button"
          data-status-filter="unread"
          className={cn(
            'status-filter-btn px-gutter-md py-1.5 rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change',
            filters.status === 'unread'
              ? 'bg-primary text-on-primary border-primary'
              : 'bg-surface-elevated text-on-surface-variant border-outline',
          )}
          onClick={() => onChange({ status: 'unread' })}
        >
          {filterCopy.statusUnread} (<span id="count-unread" className="tabular-nums">{unreadCount}</span>)
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center flex-wrap gap-gutter-xs" role="group" aria-label="Category filter">
        <button
          type="button"
          data-category-filter="all"
          className={cn(
            'category-filter-btn px-gutter-md py-1.5 rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change',
            filters.category === 'all'
              ? 'bg-primary-container text-on-surface border-primary'
              : 'bg-surface text-on-surface-variant border-outline',
          )}
          onClick={() => onChange({ category: 'all' })}
        >
          {filterCopy.categoryAll}
        </button>
        <button
          type="button"
          data-category-filter="investigation"
          className={cn(
            'category-filter-btn px-gutter-md py-1.5 rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change',
            filters.category === 'investigation'
              ? 'bg-primary-container text-on-surface border-primary'
              : 'bg-surface text-on-surface-variant border-outline',
          )}
          onClick={() => onChange({ category: 'investigation' })}
        >
          {filterCopy.categoryInvestigation}
        </button>
        <button
          type="button"
          data-category-filter="community"
          className={cn(
            'category-filter-btn px-gutter-md py-1.5 rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change',
            filters.category === 'community'
              ? 'bg-primary-container text-on-surface border-primary'
              : 'bg-surface text-on-surface-variant border-outline',
          )}
          onClick={() => onChange({ category: 'community' })}
        >
          {filterCopy.categoryCommunity}
        </button>
        <button
          type="button"
          data-category-filter="security"
          className={cn(
            'category-filter-btn px-gutter-md py-1.5 rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change',
            filters.category === 'security'
              ? 'bg-primary-container text-on-surface border-primary'
              : 'bg-surface text-on-surface-variant border-outline',
          )}
          onClick={() => onChange({ category: 'security' })}
        >
          {filterCopy.categorySecurity}
        </button>
        <button
          type="button"
          data-category-filter="account"
          className={cn(
            'category-filter-btn px-gutter-md py-1.5 rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change',
            filters.category === 'account'
              ? 'bg-primary-container text-on-surface border-primary'
              : 'bg-surface text-on-surface-variant border-outline',
          )}
          onClick={() => onChange({ category: 'account' })}
        >
          {filterCopy.categoryAccount}
        </button>
        <button
          type="button"
          data-category-filter="system"
          className={cn(
            'category-filter-btn px-gutter-md py-1.5 rounded border font-label text-label-md whitespace-nowrap transition-colors duration-state-change',
            filters.category === 'system'
              ? 'bg-primary-container text-on-surface border-primary'
              : 'bg-surface text-on-surface-variant border-outline',
          )}
          onClick={() => onChange({ category: 'system' })}
        >
          {filterCopy.categorySystem}
        </button>
      </div>
    </section>
  );
}
