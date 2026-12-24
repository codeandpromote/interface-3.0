'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  Building2,
  ChevronDown,
  ChevronRight,
  Home,
  LogOut,
  MapPin,
  Menu,
  QrCode,
  Search,
  Settings,
  Smartphone,
  TrendingUp,
  X,
} from 'lucide-react';
import { canAccessAdminView, getRoleLabel } from '@/lib/domain';
import { useAppData } from '@/lib/store';
import { LoginGate } from '../auth/LoginGate';
import { BrandLogo } from '../BrandLogo';
import { PWAInstallButton } from '../PWAWidgets';
import { useToast } from '../ToastProvider';
import { DashboardView } from './DashboardView';
import {
  ChannelPartnersView,
  DistrictsView,
  EmployeesView,
  PartnerTypesView,
  PositionsView,
  StatesView,
} from './MasterViews';
import { ExpenseTypesView, HolidaysView, NoticesView } from './WorkplaceViews';
import {
  AllOrdersView,
  OrdersPipelineView,
  PartialOrdersView,
  ProductsView,
  ProductTypesView,
  VisitPlanView,
  VisitPurposesView,
  WarehouseStockView,
} from './SalesViews';
import {
  AttendanceDetailsView,
  CurrentLocationView,
  ExpenseDetailsView,
  NewPartnerDetailsView,
  QrcConnectView,
  RouteDrawView,
  VisitDetailsView,
} from './ReportViews';
import {
  AccountAccessView,
  BrandingConfigView,
  InterfaceAccessView,
  SystemConfigView,
} from './ConfigViews';

interface NavGroup {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: { id: string; label: string }[];
}

export function AdminShell() {
  const { data, activeUserEmail, currentRole, currentWarehouseId, logOutUser } = useAppData();
  const { notify } = useToast();
  const [activeView, setActiveView] = useState('home');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    master: true,
    onsales: true,
    report: false,
    workplace: false,
    config: false,
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        id: 'master',
        label: 'Master',
        icon: Building2,
        items: [
          { id: 'position', label: 'Position' },
          { id: 'employee', label: 'Employee' },
          { id: 'state', label: 'State' },
          { id: 'district', label: 'District' },
          { id: 'partner-type', label: 'Channel Partner Type' },
          { id: 'channel-partner', label: 'Channel Partner' },
        ],
      },
      {
        id: 'workplace',
        label: 'WorkPlace',
        icon: Briefcase,
        items: [
          { id: 'holiday', label: 'Holiday' },
          { id: 'notice', label: 'Notice' },
          { id: 'expense-type', label: 'Expense Type' },
        ],
      },
      {
        id: 'onsales',
        label: 'onSALES',
        icon: TrendingUp,
        items: [
          { id: 'product-type', label: 'Product Type' },
          { id: 'product', label: 'Product' },
          ...data.warehouses
            .filter((w) => currentRole !== 'warehouse' || !currentWarehouseId || w.id === currentWarehouseId)
            .map((w) => ({
              id: `stock-${w.id}`,
              label: `Stock ${w.name}`,
            })),
          { id: 'order', label: 'Order' },
          { id: 'confirmed-order', label: 'Confirmed Order' },
          { id: 'partial-order', label: 'Partial Orders' },
          { id: 'loading-order', label: 'Loading Order' },
          { id: 'loaded-order', label: 'Loaded Order' },
          { id: 'all-orders', label: 'All Orders' },
          { id: 'visit-purpose', label: 'Visit Purpose' },
          { id: 'visit-plan', label: 'Visit Plan' },
        ],
      },
      {
        id: 'report',
        label: 'Report',
        icon: MapPin,
        items: [
          { id: 'current-location', label: 'Current Location' },
          { id: 'route-draw', label: 'Route Draw' },
          { id: 'attendance-details', label: 'Attendance Details' },
          { id: 'new-partner-details', label: 'New Channel Partner' },
          { id: 'visit-details', label: 'Visit Details' },
          { id: 'expense-details', label: 'Expense Details' },
          { id: 'qrc-connect', label: 'QRC Connect' },
        ],
      },
      {
        id: 'config',
        label: 'Config',
        icon: Settings,
        items: [
          { id: 'interface-form-access', label: 'Interface Form Access' },
          { id: 'interface-app-access', label: 'Interface App Access' },
          { id: 'system-config', label: 'System Config' },
          { id: 'branding', label: 'Branding Studio' },
          { id: 'credentials', label: 'Account & Cloud Sync' },
        ],
      },
    ],
    [data.warehouses, currentRole, currentWarehouseId]
  );

  const visibleNavGroups: NavGroup[] = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => canAccessAdminView(currentRole, item.id)),
        }))
        .filter((group) => group.items.length > 0),
    [navGroups, currentRole]
  );

  const effectiveView = canAccessAdminView(currentRole, activeView) ? activeView : 'home';

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const navigateTo = (id: string) => {
    setActiveView(id);
    setMobileMenuOpen(false);
    // Auto-expand parent group
    const parent = navGroups.find((g) => g.items.some((it) => it.id === id));
    if (parent) {
      setOpenGroups((prev) => ({ ...prev, [parent.id]: true }));
    }
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalQuery.trim().toLowerCase();
    if (!q) return;
    for (const g of visibleNavGroups) {
      const hit = g.items.find((it) => it.label.toLowerCase().includes(q));
      if (hit) {
        navigateTo(hit.id);
        setGlobalQuery('');
        return;
      }
    }
    if (q.includes('qr') && canAccessAdminView(currentRole, 'qrc-connect')) {
      navigateTo('qrc-connect');
    } else if ((q.includes('dealer') || q.includes('partner')) && canAccessAdminView(currentRole, 'channel-partner')) {
      navigateTo('channel-partner');
    } else {
      notify(`No menu item matched "${globalQuery}".`, 'info');
    }
  };

  const renderView = () => {
    if (effectiveView === 'home') return <DashboardView onNavigate={navigateTo} />;
    if (effectiveView === 'position') return <PositionsView />;
    if (effectiveView === 'employee') return <EmployeesView />;
    if (effectiveView === 'state') return <StatesView />;
    if (effectiveView === 'district') return <DistrictsView />;
    if (effectiveView === 'partner-type') return <PartnerTypesView />;
    if (effectiveView === 'channel-partner') return <ChannelPartnersView />;
    if (effectiveView === 'holiday') return <HolidaysView />;
    if (effectiveView === 'notice') return <NoticesView />;
    if (effectiveView === 'expense-type') return <ExpenseTypesView />;
    if (effectiveView === 'product-type') return <ProductTypesView />;
    if (effectiveView === 'product') return <ProductsView />;
    if (effectiveView.startsWith('stock-')) {
      return <WarehouseStockView warehouseId={effectiveView.replace(/^stock-/, '')} />;
    }
    if (effectiveView === 'order') return <OrdersPipelineView stage="order" />;
    if (effectiveView === 'confirmed-order') return <OrdersPipelineView stage="confirmed" />;
    if (effectiveView === 'partial-order') return <PartialOrdersView />;
    if (effectiveView === 'loading-order') return <OrdersPipelineView stage="loading" />;
    if (effectiveView === 'loaded-order') return <OrdersPipelineView stage="loaded" />;
    if (effectiveView === 'all-orders') return <AllOrdersView />;
    if (effectiveView === 'visit-purpose') return <VisitPurposesView />;
    if (effectiveView === 'visit-plan') return <VisitPlanView />;
    if (effectiveView === 'current-location') return <CurrentLocationView />;
    if (effectiveView === 'route-draw') return <RouteDrawView />;
    if (effectiveView === 'attendance-details') return <AttendanceDetailsView />;
    if (effectiveView === 'new-partner-details') return <NewPartnerDetailsView />;
    if (effectiveView === 'visit-details') return <VisitDetailsView />;
    if (effectiveView === 'expense-details') return <ExpenseDetailsView />;
    if (effectiveView === 'qrc-connect') return <QrcConnectView />;
    if (effectiveView === 'interface-form-access') return <InterfaceAccessView initialTab="form" />;
    if (effectiveView === 'interface-app-access') return <InterfaceAccessView initialTab="app" />;
    if (effectiveView === 'system-config') return <SystemConfigView />;
    if (effectiveView === 'branding') return <BrandingConfigView />;
    if (effectiveView === 'credentials') return <AccountAccessView />;
    return <DashboardView onNavigate={navigateTo} />;
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-2.5">
        <BrandLogo
          logoUrl={data.branding.logoUrl}
          companyName={data.branding.companyName}
          size="sm"
        />
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 truncate font-display leading-tight">
            {data.branding.appName}
          </p>
          <p className="text-[11px] text-slate-500 truncate">{data.branding.companyName}</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1" aria-label="Main navigation">
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
            effectiveView === 'home'
              ? 'brand-bg text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Home className="h-4 w-4 shrink-0" />
          <span>Home</span>
        </button>

        {visibleNavGroups.map((group) => {
          const Icon = group.icon;
          const isOpen = openGroups[group.id];
          const hasActive = group.items.some((it) => it.id === effectiveView);
          return (
            <div key={group.id} className="pt-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  hasActive ? 'text-slate-900 bg-slate-100/80' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{group.label}</span>
                </span>
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {isOpen && (
                <div className="mt-0.5 ml-3 pl-3 border-l border-slate-200 space-y-0.5">
                  {group.items.map((item) => {
                    const isActive = effectiveView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        className={`w-full text-left rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                          isActive
                            ? 'brand-bg text-white font-medium'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-1.5 bg-slate-50">
        {currentRole !== 'warehouse' && (
          <Link
            href="/field"
            className="w-full flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <Smartphone className="h-3.5 w-3.5 text-slate-500" />
            Open Field App
          </Link>
        )}
        <Link
          href="/qr"
          className="w-full flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
        >
          <QrCode className="h-3.5 w-3.5 text-slate-500" />
          QR Directory
        </Link>
      </div>
    </div>
  );

  return (
    <LoginGate portalName="Admin & Dispatch Portal">
    <div className="min-h-screen flex bg-[#F8FAFC] overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-60 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full shadow-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 z-20 rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 h-14 border-b border-slate-200 bg-white px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
            <form onSubmit={handleGlobalSearch} className="relative hidden sm:block w-64 md:w-80">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Jump to menu (e.g. Stock, QRC, Order)..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-slate-400 focus:outline-none"
              />
            </form>
            <span className="sm:hidden text-sm font-bold text-slate-900 truncate">
              {data.branding.appName}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {currentRole !== 'warehouse' && (
              <Link
                href="/field"
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Field App
              </Link>
            )}
            <span className="hidden lg:inline-block text-xs font-medium text-slate-500 px-1 whitespace-nowrap">
              {getRoleLabel(currentRole)}
              {currentWarehouseId
                ? ` · ${data.warehouses.find((w) => w.id === currentWarehouseId)?.name || currentWarehouseId}`
                : ''}
            </span>
            <button
              type="button"
              onClick={logOutUser}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{activeUserEmail ? activeUserEmail.split('@')[0] : 'Sign Out'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-[1440px] w-full mx-auto min-w-0">
          {renderView()}
        </main>
      </div>
    </div>
    </LoginGate>
  );
}
