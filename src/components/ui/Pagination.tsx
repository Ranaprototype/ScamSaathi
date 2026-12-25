import { useId } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface PaginationProps {
  /** Current page, starting at 1. */
  page: number;
  pageCount: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
  itemLabel?: string;
  ariaLabel?: string;
  className?: string;
}

const controlBase =
  'inline-flex h-8 items-center justify-center gap-1 rounded border px-2.5 font-label text-label-sm tabular-nums transition-colors duration-state-change hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-40 max-sm:min-h-11';

const inactive = 'border-outline bg-surface text-on-surface';
const active = 'border-primary bg-primary text-on-primary hover:border-primary-hover hover:bg-primary-hover';

function getPageItems(current: number, count: number): Array<number | 'ellipsis'> {
  if (count <= 7) {
    return Array.from({ length: count }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, count, current - 1, current, current + 1]);
  if (current <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }
  if (current >= count - 2) {
    pages.add(count - 1);
    pages.add(count - 2);
    pages.add(count - 3);
  }

  const sorted = [...pages].filter((pageNumber) => pageNumber >= 1 && pageNumber <= count).sort((a, b) => a - b);
  const result: Array<number | 'ellipsis'> = [];
  let previous = 0;

  for (const pageNumber of sorted) {
    if (previous && pageNumber - previous > 1) result.push('ellipsis');
    result.push(pageNumber);
    previous = pageNumber;
  }

  return result;
}

export function Pagination({
  page,
  pageCount,
  totalItems,
  pageSize,
  onPageChange,
  pageSizeOptions = [7, 10, 25],
  onPageSizeChange,
  itemLabel = 'results',
  ariaLabel = 'Pagination',
  className,
}: PaginationProps) {
  const selectId = useId();
  const safePageCount = Math.max(1, pageCount);
  const currentPage = Math.min(Math.max(1, page), safePageCount);
  const from = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const to = Math.min(totalItems, currentPage * pageSize);
  const pageItems = getPageItems(currentPage, safePageCount);

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-gutter-md">
        <p className="font-body text-body-sm tabular-nums text-on-surface-variant" aria-live="polite">
          {totalItems === 0
            ? `Showing 0 of 0 ${itemLabel}`
            : `Showing ${from}–${to} of ${totalItems} ${itemLabel}`}
        </p>

        {onPageSizeChange ? (
          <div className="flex items-center gap-gutter-xs">
            <label htmlFor={selectId} className="font-label text-label-sm text-on-surface-variant">
              Rows per page
            </label>
            <select
              id={selectId}
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              className="h-8 rounded border border-outline bg-surface pl-2.5 pr-7 font-label text-label-sm text-on-surface transition-colors duration-state-change focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary max-sm:min-h-11"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-gutter-xs">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className={cn(controlBase, inactive)}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Previous</span>
        </button>

        {pageItems.map((item, index) =>
          item === 'ellipsis' ? (
            <span
              key={`ellipsis-${index}`}
              aria-hidden="true"
              className="px-1 font-label text-label-sm text-on-surface-variant"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-label={`Page ${item}`}
              aria-current={item === currentPage ? 'page' : undefined}
              className={cn(controlBase, 'min-w-8 px-2', item === currentPage ? active : inactive)}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= safePageCount}
          className={cn(controlBase, inactive)}
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
