import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Store,
  UtensilsCrossed,
  Wallet,
  BookOpen,
  Package,
  ShoppingBag,
  ShoppingCart,
  Boxes,
  ChefHat,
  Receipt,
  BarChart3,
} from 'lucide-react';
import { ENV } from '../config/env';
import { useAuth } from '../features/auth/AuthContext';
import { ConnectionStatusBadge } from './ConnectionStatusBadge';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout, connectionStatus, hasPermission } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, visible: true },
    {
      to: '/karinderya/sales',
      label: 'Karinderya',
      icon: UtensilsCrossed,
      visible: hasPermission('karinderya:read'),
    },
    {
      to: '/karinderya/menu',
      label: 'Dishes',
      icon: BookOpen,
      visible: hasPermission('karinderya:read'),
    },
    {
      to: '/sari-sari/sales',
      label: 'Sari-Sari',
      icon: Store,
      visible: hasPermission('sari_sari:read'),
    },
    {
      to: '/sari-sari/products',
      label: 'Products',
      icon: Package,
      visible: hasPermission('sari_sari:read'),
    },
    {
      to: '/grocery-list',
      label: 'Grocery',
      icon: ShoppingCart,
      visible: true,
    },
    {
      to: '/purchases',
      label: 'Purchases',
      icon: ShoppingBag,
      visible: true,
    },
    {
      to: '/inventory',
      label: 'Stock',
      icon: Boxes,
      visible: true,
    },
    {
      to: '/production',
      label: 'Production',
      icon: ChefHat,
      visible: hasPermission('karinderya:read'),
    },
    {
      to: '/expenses',
      label: 'Expenses',
      icon: Receipt,
      visible: hasPermission('finance:read'),
    },
    {
      to: '/cash',
      label: 'Cash',
      icon: Wallet,
      visible: hasPermission('finance:read'),
    },
    {
      to: '/reports',
      label: 'Reports',
      icon: BarChart3,
      visible: hasPermission('reports:read'),
    },
    {
      to: '/users',
      label: 'Users',
      icon: Users,
      visible: hasPermission('users:read'),
    },
    {
      to: '/audit-logs',
      label: 'Logs',
      icon: ShieldCheck,
      visible: hasPermission('audit:read'),
    },
  ].filter((item) => item.visible);

  const mobileQuickTabs = [
    { to: '/', label: 'Home', icon: LayoutDashboard, visible: true },
    {
      to: '/karinderya/sales',
      label: 'Karinderya',
      icon: UtensilsCrossed,
      visible: hasPermission('karinderya:read'),
    },
    {
      to: '/sari-sari/sales',
      label: 'Sari-Sari',
      icon: Store,
      visible: hasPermission('sari_sari:read'),
    },
    { to: '/grocery-list', label: 'Grocery', icon: ShoppingCart, visible: true },
  ].filter((item) => item.visible);

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-line bg-surface-subtle text-ink">
      <div className="flex items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2">
          <span className="text-base font-bold tracking-tight text-ink">FBMS</span>
          {ENV.appEnv !== 'production' && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
              Dev
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'border border-line bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                    : 'border border-transparent text-ink-muted hover:bg-surface-muted/70 hover:text-ink'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-line p-3">
        <div className="flex items-center justify-between gap-2 px-1.5 pb-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{user?.fullName}</p>
            <p className="truncate text-xs text-ink-muted">@{user?.username}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-lg p-2 text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-56 shrink-0 lg:block print:hidden">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 max-w-[82vw] shrink-0 shadow-xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/25"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur-sm sm:px-6 print:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="-ml-1.5 rounded-lg p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-ink lg:hidden">FBMS</span>
          </div>

          <ConnectionStatusBadge status={connectionStatus} />
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Quick Bottom Bar */}
      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white/95 backdrop-blur-sm lg:hidden print:hidden"
      >
        {mobileQuickTabs.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
                  isActive ? 'text-ink' : 'text-ink-muted'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-ink-muted"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
