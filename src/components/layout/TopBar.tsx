import type { RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, ShieldPlus } from 'lucide-react';
import { Button, IconButton } from '@/components/ui';
import { GlobalSearch } from '@/components/layout/GlobalSearch';
import { NotificationsPopover } from '@/components/layout/NotificationsPopover';
import { ProfileMenu } from '@/components/layout/ProfileMenu';

export interface TopBarProps {
  mobileOpen: boolean;
  onOpenSidebar: () => void;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
}

export function TopBar({ mobileOpen, onOpenSidebar, menuButtonRef }: TopBarProps) {
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-gutter-lg border-b border-outline bg-surface px-gutter-xl">
      <div className="flex min-w-0 flex-1 items-center gap-gutter-md">
        <IconButton
          ref={menuButtonRef}
          icon={Menu}
          label="Open navigation"
          variant="ghost"
          size="md"
          onClick={onOpenSidebar}
          aria-expanded={mobileOpen}
          aria-controls="app-sidebar"
          className="max-lg:min-h-11 max-lg:min-w-11 lg:hidden"
        />

        <GlobalSearch />
      </div>

      <div className="flex shrink-0 items-center gap-gutter-md">
        <Button
          variant="primary"
          size="md"
          leftIcon={<ShieldPlus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => navigate('/investigations/new')}
          className="max-sm:px-3 max-lg:min-h-11"
        >
          New Investigation
        </Button>

        <NotificationsPopover />
        <ProfileMenu />
      </div>
    </header>
  );
}
