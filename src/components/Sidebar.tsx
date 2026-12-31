import {
  Home,
  Images,
  Layers,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import type { ViewId } from '../types/compositor';

interface SidebarProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  templateCount: number;
  imageCount: number;
  mobileOpen: boolean;
  onToggleMobile: () => void;
}

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'templates', label: 'Templates', icon: Layers },
  { id: 'composer', label: 'Image Composer', icon: Images },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeView,
  onSelectView,
  templateCount,
  imageCount,
  mobileOpen,
  onToggleMobile,
}: SidebarProps) {
  const renderNav = (closeOnSelect: boolean) => (
    <div className="flex h-full flex-col justify-between bg-[#F5F6F8]">
      <div>
        <div className="flex h-14 items-center justify-between px-4 border-b border-[#E2E5EA]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#171A1F] text-white">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="truncate text-[15px] font-semibold tracking-tight text-[#171A1F]">
              Plateform
            </span>
          </div>
          {closeOnSelect && (
            <button
              type="button"
              onClick={onToggleMobile}
              aria-label="Close navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#525866] hover:bg-[#E7E9EE] lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav aria-label="Primary navigation" className="px-2.5 py-3 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            const count =
              id === 'templates'
                ? templateCount
                : id === 'composer'
                  ? imageCount
                  : undefined;

            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectView(id);
                  if (closeOnSelect && mobileOpen) onToggleMobile();
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-[13px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                  active
                    ? 'bg-white text-[#171A1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)] border border-[#E2E5EA]'
                    : 'text-[#525866] border border-transparent hover:bg-[#EBEDF2] hover:text-[#171A1F]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-[#1D4ED8]' : 'text-[#6C7382]'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </span>
                {typeof count === 'number' && (
                  <span className="font-mono text-[11px] tabular-nums text-[#6C7382] ml-2">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#E2E5EA] px-4 py-3 text-[12px] text-[#6C7382]">
        <div className="font-medium text-[#525866]">Source Protection</div>
        <div className="mt-0.5 leading-snug">
          Originals are never altered. Exports are lossless PNG.
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-[228px] lg:shrink-0 border-r border-[#E2E5EA]">
        {renderNav(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            aria-label="Dismiss navigation overlay"
            onClick={onToggleMobile}
            className="fixed inset-0 bg-black/25"
          />
          <aside className="relative z-50 w-[260px] max-w-[80vw] border-r border-[#E2E5EA] shadow-xl">
            {renderNav(true)}
          </aside>
        </div>
      )}

      {/* Compact mobile trigger button rendered by parent header */}
      <span className="hidden" aria-hidden="true">
        <Menu />
      </span>
    </>
  );
}
