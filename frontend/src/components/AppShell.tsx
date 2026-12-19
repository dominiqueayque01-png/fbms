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
      label: 'Karinderya Sales',
      icon: UtensilsCrossed,
      visible: hasPermission('karinderya:read'),
    },
    {
      to: '/karinderya/menu',
      label: 'Karinderya Menu',
      icon: BookOpen,
      visible: hasPermission('karinderya:read'),
    },
    {
      to: '/sari-sari/sales',
      label: 'Sari-Sari Sales',
      icon: Store,
      visible: hasPermission('sari_sari:read'),
    },
    {
      to: '/sari-sari/products',
      label: 'Sari-Sari Products',
      icon: Package,
      visible: hasPermission('sari_sari:read'),
    },
    {
      to: '/grocery-list',
      label: 'Balintawak Grocery List',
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
      label: 'Inventory Ledger',
      icon: Boxes,
      visible: true,
    },
    {
      to: '/production',
      label: 'Food Production',
      icon: ChefHat,
      visible: hasPermission('karinderya:read'),
    },
    {
      to: '/expenses',
      label: 'Expenses & Bills',
      icon: Receipt,
      visible: hasPermission('finance:read'),
    },
    {
      to: '/cash',
      label: 'Shared Cash & Closing',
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
      label: 'Users & Staff',
      icon: Users,
      visible: hasPermission('users:read'),
    },
    {
      to: '/audit-logs',
      label: 'Audit Logs',
      icon: ShieldCheck,
      visible: hasPermission('audit:read'),
    },
  ].filter((item) => item.visible);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <p className="text-base font-semibold tracking-tight text-white">FBMS</p>
          <p className="text-xs text-slate-400">Karinderya &amp; Sari-Sari</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Active Modules
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="mb-3">
          <p className="text-sm font-medium text-white">{user?.fullName}</p>
          <p className="text-xs text-slate-400">
            @{user?.username} · {user?.roles.join(', ')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-700"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 lg:block print:hidden">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw] shrink-0 shadow-xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {ENV.appEnv !== 'production' && (
          <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-semibold text-slate-950 print:hidden">
            DEVELOPMENT ENVIRONMENT — Local development data only (Timezone: {ENV.timezone})
          </div>
        )}

        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-6 w-6" />
            </button>
            <div>
              <h1 className="text-sm font-semibold text-slate-900 sm:text-base">
                Family Business Management System
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Separate business records · One shared cash pool
              </p>
            </div>
          </div>

          <ConnectionStatusBadge status={connectionStatus} />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
