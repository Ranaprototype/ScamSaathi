import {
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface DropdownMenuItem {
  id: string;
  label: ReactNode;
  icon?: LucideIcon;
  onSelect?: () => void;
  /** Internal paths use React Router Link. External URLs use a normal anchor. */
  href?: string;
  disabled?: boolean;
  separatorBefore?: boolean;
}

export interface DropdownMenuProps {
  /** Single trigger element. It receives ref, click, and ARIA menu attributes. */
  trigger: ReactElement;
  items: DropdownMenuItem[];
  align?: 'start' | 'end';
  header?: ReactNode;
  footer?: ReactNode;
  ariaLabel?: string;
  menuClassName?: string;
}

type TriggerElementProps = HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement> };

const itemClass =
  'flex w-full items-center gap-gutter-sm px-gutter-md py-gutter-sm text-left font-body text-body-sm text-on-surface transition-colors duration-state-change hover:bg-surface-elevated focus-visible:bg-surface-elevated focus-visible:outline-none aria-disabled:cursor-not-allowed aria-disabled:opacity-40 disabled:cursor-not-allowed disabled:opacity-40 max-sm:min-h-11';

export function DropdownMenu({
  trigger,
  items,
  align = 'end',
  header,
  footer,
  ariaLabel = 'Menu',
  menuClassName,
}: DropdownMenuProps) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const triggerProps = isValidElement(trigger) ? (trigger.props as TriggerElementProps) : null;
  const externalTriggerRef = triggerProps?.ref;

  // Merge the internal trigger ref with any ref supplied by the parent.
  const setTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      triggerRef.current = node;
      if (!externalTriggerRef) return;
      if (typeof externalTriggerRef === 'function') {
        externalTriggerRef(node);
      } else {
        (externalTriggerRef as { current: HTMLElement | null }).current = node;
      }
    },
    [externalTriggerRef],
  );

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setPosition(null);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const menuEl = menuRef.current;
    if (!triggerEl || !menuEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const menuRect = menuEl.getBoundingClientRect();
    const padding = 8;
    const gap = 8;

    let left = align === 'end' ? triggerRect.right - menuRect.width : triggerRect.left;
    left = Math.min(
      Math.max(left, padding),
      Math.max(padding, window.innerWidth - menuRect.width - padding),
    );

    let top = triggerRect.bottom + gap;
    if (
      top + menuRect.height > window.innerHeight - padding &&
      triggerRect.top - gap - menuRect.height >= padding
    ) {
      top = triggerRect.top - gap - menuRect.height;
    }

    setPosition({ top, left });
  }, [align]);

  useLayoutEffect(() => {
    if (open) updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const frame = window.requestAnimationFrame(() => {
      const menuEl = menuRef.current;
      if (!menuEl) return;
      const firstItem = menuEl.querySelector<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"])',
      );
      firstItem?.focus({ preventScroll: true });
    });

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    }

    function handleViewportChange() {
      updatePosition();
    }

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, close, updatePosition]);

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }

    if (event.key === 'Tab') {
      close(false);
      return;
    }

    const menuEl = menuRef.current;
    if (!menuEl) return;

    const menuItems = Array.from(
      menuEl.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'),
    );
    if (menuItems.length === 0) return;

    const currentIndex = menuItems.indexOf(document.activeElement as HTMLElement);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowDown') {
      nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % menuItems.length;
    } else if (event.key === 'ArrowUp') {
      nextIndex = currentIndex <= 0 ? menuItems.length - 1 : currentIndex - 1;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = menuItems.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      menuItems[nextIndex]?.focus();
    }
  }

  const triggerNode =
    isValidElement(trigger) && triggerProps
      ? cloneElement(trigger as ReactElement<TriggerElementProps>, {
          ref: setTriggerRef,
          onClick: (event: ReactMouseEvent<HTMLElement>) => {
            triggerProps.onClick?.(event);
            if (!event.defaultPrevented) {
              setOpen((current) => !current);
            }
          },
          onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
            triggerProps.onKeyDown?.(event);
            if (event.defaultPrevented) return;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setOpen(true);
            }
          },
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-controls': open ? menuId : undefined,
        })
      : trigger;

  return (
    <>
      {triggerNode}
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label={ariaLabel}
              onKeyDown={handleMenuKeyDown}
              style={
                position
                  ? { top: position.top, left: position.left }
                  : { top: 0, left: 0, visibility: 'hidden' }
              }
              className={cn(
                'animate-popover fixed z-50 w-56 max-w-[calc(100vw-1rem)] rounded-md border border-outline bg-surface py-gutter-xs shadow-sm',
                menuClassName,
              )}
            >
              {header ? (
                <div className="border-b border-outline-subtle px-gutter-md py-gutter-sm">{header}</div>
              ) : null}

              {items.map((item) => {
                const Icon = item.icon;

                const content = (
                  <>
                    {Icon ? (
                      <Icon className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
                    ) : null}
                    <span className="min-w-0 flex-1">{item.label}</span>
                  </>
                );

                const separator = item.separatorBefore ? (
                  <div role="separator" className="my-gutter-xs border-t border-outline-subtle" />
                ) : null;

                if (item.disabled) {
                  return (
                    <Fragment key={item.id}>
                      {separator}
                      <button
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        disabled
                        aria-disabled="true"
                        className={itemClass}
                      >
                        {content}
                      </button>
                    </Fragment>
                  );
                }

                if (item.href) {
                  const isInternal = item.href.startsWith('/');

                  return (
                    <Fragment key={item.id}>
                      {separator}
                      {isInternal ? (
                        <Link
                          to={item.href}
                          role="menuitem"
                          tabIndex={-1}
                          className={itemClass}
                          onClick={() => {
                            item.onSelect?.();
                            close(false);
                          }}
                        >
                          {content}
                        </Link>
                      ) : (
                        <a
                          href={item.href}
                          role="menuitem"
                          tabIndex={-1}
                          className={itemClass}
                          onClick={() => {
                            item.onSelect?.();
                            close(false);
                          }}
                        >
                          {content}
                        </a>
                      )}
                    </Fragment>
                  );
                }

                return (
                  <Fragment key={item.id}>
                    {separator}
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={-1}
                      className={itemClass}
                      onClick={() => {
                        item.onSelect?.();
                        close(false);
                      }}
                    >
                      {content}
                    </button>
                  </Fragment>
                );
              })}

              {footer ? (
                <div className="border-t border-outline-subtle px-gutter-md py-gutter-sm">{footer}</div>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
