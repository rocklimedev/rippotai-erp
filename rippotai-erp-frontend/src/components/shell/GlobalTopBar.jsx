// Global top bar across every app page and Home: Rippotai monogram and wordmark,
// a wide search field, then approvals or submissions, chat, notifications and the user menu.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Send, LayoutGrid, Menu } from 'lucide-react';
import { MODULE_ICONS } from '@/components/icons/ModuleIcons';
import { APP_META, LANDING_ORDER } from '@/config/appNav';
import { useAccess } from '@/hooks/use-permission';
import { useAuth } from '@/context/AuthContext';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMyApprovalsCount } from '@/api/doc-flow/approvals.api';
import { canAccessMyApprovals, canAccessMySubmissions } from '@/lib/permissions';
import CommandShellSearch from '../search/CommandShellSearch';
import NotificationsBell from '../dashboard/NotificationsBell';
import CliqIcon from '../icons/ChatIcon';
import { useCliqChat } from '../cliq/context';
import UserMenu from '../users/UserMenu';
import monogram from '@/assets/brand/rippotai-monogram.png';
import './shell.css';

export function AppSwitcher({ app }) {
  const nav = useNavigate();
  const access = useAccess();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inos-topbar__apps"
          title="All Apps"
          aria-label="All Apps"
          data-testid="app-switcher-btn"
        >
          <LayoutGrid size={15} aria-hidden />
          <span>All Apps</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        className="w-[420px] max-w-[calc(100vw-24px)] inos-menu"
        style={{ padding: 10 }}
      >
        <div className="inos-menu__label">Apps</div>
        <div className="grid grid-cols-4 gap-1">
          {LANDING_ORDER.filter((k) => access.canOpenApp(k)).map((k) => {
            const Icon = MODULE_ICONS[k];
            const meta = APP_META[k];
            return (
              <button
                key={k}
                type="button"
                data-testid={`app-switcher-item-${k}`}
                onClick={() => {
                  setOpen(false);
                  nav(meta.base);
                }}
                className={`inos-side__app-tile ${k === app ? 'is-active' : ''}`}
              >
                <span className="inos-side__app-tile-icon">{Icon && <Icon />}</span>
                <span>{meta.name}</span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ChatButton() {
  const { open, cliqConnected, toggleChat } = useCliqChat();
  return (
    <button
      type="button"
      onClick={toggleChat}
      aria-label="Chat"
      aria-pressed={open}
      title={cliqConnected ? 'Chat' : 'Chat (Not Connected)'}
      className="inos-topbar__tool"
    >
      <CliqIcon size={19} />
      <span
        className="inos-topbar__dot"
        style={{ background: cliqConnected ? 'var(--ok-dot)' : 'var(--mute-dot)' }}
      />
    </button>
  );
}

export function ApprovalsButton() {
  const { user } = useAuth();
  const allowed = canAccessMyApprovals(user);
  const count = useMyApprovalsCount(!allowed);
  if (!allowed) return <SubmissionsButton />;
  return (
    <Link
      to="/approvals"
      className="inos-topbar__tool inos-topbar__approvals"
      title="My Approvals"
      aria-label={count == null ? 'My Approvals' : `My approvals, ${count} pending`}
      data-testid="topbar-approvals"
    >
      <CheckCircle2 size={19} aria-hidden />
      <span className="inos-topbar__approvals-label">Approvals</span>
      {count > 0 && <span className="inos-topbar__badge">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}

function SubmissionsButton() {
  const { user } = useAuth();
  const allowed = canAccessMySubmissions(user);
  if (!allowed) return null;
  return (
    <Link
      to="/submissions"
      className="inos-topbar__tool inos-topbar__approvals"
      title="My Submissions"
      aria-label="My Submissions"
      data-testid="topbar-submissions"
    >
      <Send size={19} aria-hidden />
      <span className="inos-topbar__approvals-label">Submissions</span>
    </Link>
  );
}

export default function GlobalTopBar({ app = 'dashboard', onOpenMenu, menuHidden = false, menuButtonRef, menuLabel, menuExpanded }) {
  return (
    <header className="inos-topbar" data-testid={`topheader-${app}`}>
      {onOpenMenu && (
        <button
          ref={menuButtonRef}
          type="button"
          className="inos-topbar__menu"
          onClick={onOpenMenu}
          aria-label={menuLabel || (menuHidden ? 'Show Menu' : 'Open Menu')}
          title={menuLabel || (menuHidden ? 'Show Menu' : undefined)}
          aria-expanded={menuExpanded}
          aria-haspopup={menuExpanded !== undefined ? 'dialog' : undefined}
        >
          <Menu size={20} />
        </button>
      )}
      <Link
        to="/dashboard"
        className="inos-topbar__brand"
        title="Rippotai Home"
        aria-label="Rippotai Home"
        data-testid="rippotai-logo"
      >
        <img className="inos-topbar__monogram" src={monogram} alt="" width={30} height={30} />
        <img
          className="inos-topbar__wordmark"
          src={`${import.meta.env.BASE_URL}rippotai-wordmark.png`}
          alt=""
          width={1456}
          height={342}
        />
      </Link>
      {app !== 'dashboard' && (
        <>
          <span className="inos-topbar__sep" aria-hidden />
          <AppSwitcher app={app} />
        </>
      )}
      <div className="inos-topbar__search">
        <CommandShellSearch currentApp={app} />
      </div>
      <div className="inos-topbar__tools">
        <ApprovalsButton />
        <ChatButton />
        <NotificationsBell side="bottom" align="end" />
        <UserMenu side="bottom" align="end" compact />
      </div>
    </header>
  );
}
