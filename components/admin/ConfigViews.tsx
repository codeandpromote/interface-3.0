'use client';

import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Database,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useAppData } from '@/lib/store';
import {
  APP_ACCESS_CATALOG,
  BOOTSTRAP_ADMIN_EMAIL,
  FORM_ACCESS_CATALOG,
  FUNCTION_ACCESS_CATALOG,
  getDefaultRouteForRole,
  getRoleLabel,
} from '@/lib/domain';
import { BrandingConfig, RoleAccess, Warehouse } from '@/lib/types';
import { BrandLogo } from '../BrandLogo';
import { DataToolbar, triggerCsvDownload } from '../DataToolbar';
import { useToast } from '../ToastProvider';

export function InterfaceAccessView({ initialTab = 'form' }: { initialTab?: 'form' | 'app' }) {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [selectedPosId, setSelectedPosId] = useState(data.positions[0]?.id || 'pos-1');
  const [activeTab, setActiveTab] = useState<'form' | 'app' | 'function' | 'otrack'>(initialTab);

  const currentAccess: RoleAccess =
    data.roleAccess.find((r) => r.positionId === selectedPosId) || {
      positionId: selectedPosId,
      formAccess: [],
      appAccess: [],
      functionAccess: [],
      otrackEnabled: true,
      shiftStart: '09:00',
      shiftEnd: '19:30',
    };

  const patchAccess = (mutator: (prev: RoleAccess) => RoleAccess) => {
    updateState((prev) => {
      const exists = prev.roleAccess.some((r) => r.positionId === selectedPosId);
      const base = exists
        ? prev.roleAccess
        : [...prev.roleAccess, currentAccess];
      return {
        ...prev,
        roleAccess: base.map((r) => (r.positionId === selectedPosId ? mutator(r) : r)),
      };
    });
  };

  const toggleItem = (field: 'formAccess' | 'appAccess' | 'functionAccess', value: string) => {
    patchAccess((r) => {
      const has = r[field].includes(value);
      return {
        ...r,
        [field]: has ? r[field].filter((x) => x !== value) : [...r[field], value],
      };
    });
  };

  const posName = data.positions.find((p) => p.id === selectedPosId)?.name || 'Position';

  return (
    <div className="space-y-4">
      <DataToolbar
        title={initialTab === 'app' ? 'Interface App Access' : 'Interface Access'}
        subtitle="Configure module visibility, mobile PWA screens, action permissions, and oTRACK shifts per position"
      />

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end justify-between gap-3">
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>Position Name</span>
          <select
            value={selectedPosId}
            onChange={(e) => setSelectedPosId(e.target.value)}
            className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-w-[220px] min-h-[38px]"
          >
            {data.positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/80 p-1">
          {[
            { id: 'form', label: 'Form Access' },
            { id: 'app', label: 'App Access' },
            { id: 'function', label: 'Function Access' },
            { id: 'otrack', label: 'oTRACK Settings' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as 'form' | 'app' | 'function' | 'otrack')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                activeTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => notify(`Permissions saved for ${posName}.`)}
          className="inline-flex items-center gap-1.5 rounded-lg brand-bg px-3.5 py-1.5 text-xs font-medium text-white min-h-[38px]"
        >
          <Save className="h-3.5 w-3.5" />
          Save Changes
        </button>
      </div>

      {activeTab === 'form' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FORM_ACCESS_CATALOG.map((grp) => (
            <div key={grp.group} className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-900">{grp.group}</h2>
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = grp.items.every((it) => currentAccess.formAccess.includes(it));
                    patchAccess((r) => ({
                      ...r,
                      formAccess: allSelected
                        ? r.formAccess.filter((x) => !grp.items.includes(x))
                        : Array.from(new Set([...r.formAccess, ...grp.items])),
                    }));
                  }}
                  className="text-[11px] font-medium text-blue-700 hover:underline"
                >
                  Toggle All
                </button>
              </div>
              <div className="p-3 space-y-2">
                {grp.items.map((item) => (
                  <label key={item} className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentAccess.formAccess.includes(item)}
                      onChange={() => toggleItem('formAccess', item)}
                      className="h-4 w-4 rounded border-slate-300 accent-[#1B2464]"
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'app' && (
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Mobile Field PWA Screens</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Control which workflows appear inside the <span className="font-mono">/field</span> mobile app for {posName}.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {APP_ACCESS_CATALOG.map((item) => (
              <label
                key={item}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={currentAccess.appAccess.includes(item)}
                  onChange={() => toggleItem('appAccess', item)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#1B2464]"
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'function' && (
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Operational Function Access</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Fine-grained action controls for orders, stock updates, approvals, and CSV operations.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {FUNCTION_ACCESS_CATALOG.map((item) => (
              <label
                key={item}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={currentAccess.functionAccess.includes(item)}
                  onChange={() => toggleItem('functionAccess', item)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#1B2464]"
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'otrack' && (
        <div className="max-w-lg rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">oTRACK Location Tracking Window</h2>
          <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={currentAccess.otrackEnabled}
              onChange={(e) => patchAccess((r) => ({ ...r, otrackEnabled: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 accent-[#1B2464]"
            />
            <span>Enable live GPS check-ins &amp; route drawing for {posName}</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>Shift Start Time</span>
              <input
                type="time"
                value={currentAccess.shiftStart}
                onChange={(e) => patchAccess((r) => ({ ...r, shiftStart: e.target.value }))}
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>Shift End Time</span>
              <input
                type="time"
                value={currentAccess.shiftEnd}
                onChange={(e) => patchAccess((r) => ({ ...r, shiftEnd: e.target.value }))}
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}

export function SystemConfigView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [newWarehouse, setNewWarehouse] = useState({ name: '', code: '', location: '' });
  const [newLoadingPos, setNewLoadingPos] = useState('');

  const updateConfigVal = (id: string, value: string) => {
    updateState((prev) => ({
      ...prev,
      systemConfigs: prev.systemConfigs.map((c) => (c.id === id ? { ...c, value } : c)),
    }));
  };

  const addWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWarehouse.name.trim()) return;
    const wh: Warehouse = {
      id: newWarehouse.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString(36),
      name: newWarehouse.name.trim(),
      code: newWarehouse.code.trim().toUpperCase() || 'WH',
      location: newWarehouse.location.trim(),
      active: true,
    };
    updateState((prev) => ({ ...prev, warehouses: [...prev.warehouses, wh] }));
    setNewWarehouse({ name: '', code: '', location: '' });
    notify(`Warehouse "${wh.name}" added.`);
  };

  const addLoadingPos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLoadingPos.trim()) return;
    if (data.loadingPositions.includes(newLoadingPos.trim())) return;
    updateState((prev) => ({
      ...prev,
      loadingPositions: [...prev.loadingPositions, newLoadingPos.trim()],
    }));
    setNewLoadingPos('');
    notify('Loading position added.');
  };

  return (
    <div className="space-y-6">
      <DataToolbar
        title="System Configuration"
        subtitle="Global ERP parameters, warehouse hubs, and truck loading bay positions"
        onExportCsv={() =>
          triggerCsvDownload(
            'system-config.csv',
            ['#', 'Key', 'Value', 'Description'],
            data.systemConfigs.map((c, i) => [i + 1, c.key, c.value, c.description])
          )
        }
      />

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Key</th>
              <th className="py-2.5 px-3 text-left font-medium">Value</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.systemConfigs.map((cfg, i) => (
              <tr key={cfg.id}>
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3 font-mono text-xs font-semibold text-blue-800">{cfg.key}</td>
                <td className="py-2.5 px-3">
                  <input
                    value={cfg.value}
                    onChange={(e) => updateConfigVal(cfg.id, e.target.value)}
                    aria-label={cfg.key}
                    className="w-full max-w-xs rounded-md border border-slate-300 px-2.5 py-1 text-xs font-mono text-slate-900"
                  />
                </td>
                <td className="py-2.5 px-3 text-xs text-slate-600">{cfg.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Warehouses</h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {data.warehouses.map((w) => (
              <div key={w.id} className="flex items-center justify-between px-3 py-2 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    {w.name} <span className="font-mono text-slate-500">({w.code})</span>
                  </p>
                  <p className="text-slate-500">{w.location || 'West Bengal'}</p>
                </div>
                <span className="font-medium text-emerald-700">{w.active ? 'Active' : 'Inactive'}</span>
              </div>
            ))}
          </div>
          <form onSubmit={addWarehouse} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              placeholder="Warehouse Name"
              value={newWarehouse.name}
              onChange={(e) => setNewWarehouse({ ...newWarehouse, name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <input
              placeholder="Code (e.g. WH-E)"
              value={newWarehouse.code}
              onChange={(e) => setNewWarehouse({ ...newWarehouse, code: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg brand-bg px-3 py-1.5 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add Warehouse
            </button>
          </form>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Loading Positions</h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {data.loadingPositions.map((pos) => (
              <div key={pos} className="flex items-center justify-between px-3 py-2 text-xs">
                <span className="font-medium text-slate-800">{pos}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateState((prev) => ({
                      ...prev,
                      loadingPositions: prev.loadingPositions.filter((p) => p !== pos),
                    }))
                  }
                  aria-label={`Remove ${pos}`}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={addLoadingPos} className="flex gap-2">
            <input
              placeholder="e.g. Position 4"
              value={newLoadingPos}
              onChange={(e) => setNewLoadingPos(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg brand-bg px-3 py-1.5 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export function BrandingConfigView() {
  const { data, updateBranding } = useAppData();
  const { notify } = useToast();
  const [form, setForm] = useState<BrandingConfig>(data.branding);
  const [saving, setSaving] = useState(false);

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 220;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setForm((prev) => ({ ...prev, logoUrl: canvas.toDataURL('image/png', 0.9) }));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateBranding(form);
      notify('Brand identity updated across Admin, Field App, and QR Connect.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Branding Studio"
        subtitle="White-label company identity, colors, logo, and public Cloudflare subdomain for QR standees"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSave} className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>Company Name *</span>
              <input
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>App Name *</span>
              <input
                required
                value={form.appName}
                onChange={(e) => setForm({ ...form, appName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>Short Name (PWA Home)</span>
              <input
                value={form.shortName}
                onChange={(e) => setForm({ ...form, shortName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>Support Phone</span>
              <input
                value={form.supportPhone}
                onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>Support Email</span>
              <input
                type="email"
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span className="inline-flex items-center gap-1">
                <Globe className="h-3.5 w-3.5 text-slate-400" /> Public Cloudflare Base URL
              </span>
              <input
                type="url"
                placeholder="https://erp.yourdomain.com"
                value={form.publicBaseUrl}
                onChange={(e) => setForm({ ...form, publicBaseUrl: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>Primary Color (Navy)</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.primaryColor}
                  onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                  className="h-9 w-12 rounded border border-slate-300 p-0.5 cursor-pointer"
                />
                <input
                  value={form.primaryColor}
                  onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>Accent Color (Amber)</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.accentColor}
                  onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                  className="h-9 w-12 rounded border border-slate-300 p-0.5 cursor-pointer"
                />
                <input
                  value={form.accentColor}
                  onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Company Logo</span>
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogo logoUrl={form.logoUrl} companyName={form.companyName} size="md" />
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                Upload PNG / JPG
                <input type="file" accept="image/*" onChange={handleLogoFile} className="hidden" />
              </label>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoUrl: '' })}
                  className="text-xs text-slate-500 hover:text-red-600"
                >
                  Reset to Default Emblem
                </button>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setForm(data.branding)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Revert
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? 'Applying...' : 'Apply Branding'}
            </button>
          </div>
        </form>

        {/* Live QR Header Preview */}
        <aside className="lg:col-span-5 space-y-3">
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Live QR Connect Preview
            </div>
            <div className="p-4 bg-slate-100">
              <div className="mx-auto max-w-xs rounded-lg overflow-hidden border border-slate-200 bg-white shadow-sm">
                <div
                  className="px-4 py-3 flex items-center justify-between gap-2"
                  style={{ backgroundColor: form.accentColor || '#EBA321' }}
                >
                  <span
                    className="text-sm font-bold leading-tight"
                    style={{ color: form.primaryColor || '#1B2464' }}
                  >
                    {form.companyName || 'Company Name'}
                  </span>
                  <BrandLogo logoUrl={form.logoUrl} companyName={form.companyName} size="sm" />
                </div>
                <div className="p-4 space-y-2.5 text-[11px]">
                  <div>
                    <p className="font-bold text-slate-900">NAME</p>
                    <div className="mt-1 h-7 rounded border border-slate-200 bg-slate-50" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">CONTACT NO.</p>
                    <div className="mt-1 h-7 rounded border border-slate-200 bg-slate-50" />
                  </div>
                  <div
                    className="mt-3 rounded-md py-2 text-center text-xs font-semibold text-white"
                    style={{ backgroundColor: form.primaryColor || '#1B2464' }}
                  >
                    Submit
                  </div>
                </div>
              </div>
              <p className="mt-3 text-center text-[11px] text-slate-500 font-mono break-all">
                QR Base: {form.publicBaseUrl || 'Current domain (auto-detected)'}/qr/ANI087
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function AccountAccessView() {
  const {
    data,
    user,
    pilotUser,
    pilotToken,
    activeUserEmail,
    currentRole,
    cloudConnected,
    isSyncing,
    syncStatus,
    refreshWorkspace,
    clearOperationalData,
    seedCloudWorkspace,
    resetDemoData,
    signInGoogle,
    logOutUser,
  } = useAppData();
  const { notify } = useToast();
  const [seeding, setSeeding] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [draftPasswords, setDraftPasswords] = useState<Record<string, string>>({});
  const [draftWarehouses, setDraftWarehouses] = useState<Record<string, string>>({});
  const [savingEmail, setSavingEmail] = useState('');
  const [revokingEmail, setRevokingEmail] = useState('');
  const [pilotUsersList, setPilotUsersList] = useState<
    {
      email: string;
      name: string;
      role: string;
      warehouseId?: string;
      hasBoundDevice?: boolean;
      boundDeviceLabel?: string;
      boundAt?: string;
    }[]
  >([]);

  React.useEffect(() => {
    if (!pilotToken || currentRole !== 'admin') return;
    let cancelled = false;
    fetch('/api/pilot-auth/users', {
      headers: { Authorization: `Bearer ${pilotToken}` },
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { users?: typeof pilotUsersList } | null) => {
        if (!cancelled && Array.isArray(body?.users)) {
          setPilotUsersList(body.users);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pilotToken, currentRole]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedCloudWorkspace();
      notify('Workspace seeded with sample data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleClearOperational = async () => {
    setClearing(true);
    try {
      await clearOperationalData();
      notify('Cleared sample orders, attendance, visits, expenses, and QRC tickets. Masters & accounts kept.');
    } finally {
      setClearing(false);
    }
  };

  const handleSetPilotPassword = async (acc: {
    email: string;
    name: string;
    role: string;
    assignedWarehouseId?: string;
  }) => {
    if (!pilotToken) {
      notify('Sign in with your Pilot Admin password to set staff passwords.', 'info');
      return;
    }
    const nextPassword = draftPasswords[acc.email] || '';
    const existing = pilotUsersList.find((u) => u.email === acc.email.toLowerCase());
    if (!existing && nextPassword.length < 8) {
      notify('Enter at least 8 characters for the password.', 'error');
      return;
    }
    if (nextPassword && nextPassword.length < 8) {
      notify('Password must be at least 8 characters.', 'error');
      return;
    }
    const warehouseId =
      acc.role === 'warehouse'
        ? draftWarehouses[acc.email] || acc.assignedWarehouseId || data.warehouses[0]?.id
        : undefined;
    setSavingEmail(acc.email);
    try {
      const res = await fetch('/api/pilot-auth/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pilotToken}`,
        },
        body: JSON.stringify({
          email: acc.email,
          name: acc.name,
          role: acc.role,
          password: nextPassword || undefined,
          warehouseId,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; users?: typeof pilotUsersList };
      if (!res.ok) {
        notify(body.error || 'Could not update account.', 'error');
        return;
      }
      if (Array.isArray(body.users)) setPilotUsersList(body.users);
      setDraftPasswords((prev) => ({ ...prev, [acc.email]: '' }));
      notify(
        nextPassword
          ? `Pilot password saved for ${acc.email}.`
          : `Warehouse assignment updated for ${acc.email}.`
      );
    } catch {
      notify('Network error while saving account.', 'error');
    } finally {
      setSavingEmail('');
    }
  };

  const handleRevokeDevice = async (email: string) => {
    if (!pilotToken) return;
    setRevokingEmail(email);
    try {
      const res = await fetch('/api/pilot-auth/revoke-device', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pilotToken}`,
        },
        body: JSON.stringify({ email }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; users?: typeof pilotUsersList };
      if (!res.ok) {
        notify(body.error || 'Could not revoke device.', 'error');
        return;
      }
      if (Array.isArray(body.users)) setPilotUsersList(body.users);
      notify(`Device revoked for ${email}. Active sessions signed out; next login binds a new device.`);
    } catch {
      notify('Network error while revoking device.', 'error');
    } finally {
      setRevokingEmail('');
    }
  };

  const roleAccounts = [
    {
      name: 'Primary Owner (Bootstrap Admin)',
      role: 'admin' as const,
      position: 'OWNER',
      email: BOOTSTRAP_ADMIN_EMAIL,
      assignedWarehouseId: undefined as string | undefined,
    },
    ...data.employees
      .filter((e) => e.active)
      .map((e) => ({
        name: e.name,
        role: e.role,
        position: e.positionName,
        email: e.email,
        assignedWarehouseId: e.assignedWarehouseId,
      })),
  ].filter((a) => a.email);

  const canManagePilotPasswords = Boolean(pilotToken && currentRole === 'admin');

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Credential & Cloud Sync"
        subtitle="Role-based sign-in accounts (Admin, ASO, CSE, Warehouse), pilot password management, and data recovery"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Active Session &amp; Sync
          </div>
          {user || pilotUser ? (
            <div className="space-y-2 text-xs text-slate-700">
              <p>
                Signed in as <strong className="text-slate-900">{activeUserEmail}</strong> ({getRoleLabel(currentRole)})
              </p>
              <p className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <Cloud className="h-3.5 w-3.5" />
                {user
                  ? isSyncing
                    ? 'Syncing with Firestore...'
                    : cloudConnected
                      ? 'Cloud sync active'
                      : 'Local cache active'
                  : syncStatus === 'live'
                    ? 'Server live sync active (cross-device orders, attendance, GPS & QR tickets)'
                    : isSyncing
                      ? 'Syncing with server...'
                      : 'Local cache active (retrying server sync)'}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={logOutUser}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs text-slate-600">
              <p>Sign in with Google or an enabled pilot/Firebase account to sync across devices.</p>
              <button
                type="button"
                onClick={() => signInGoogle().catch(() => notify('Sign-in cancelled or blocked.', 'info'))}
                className="inline-flex items-center gap-2 rounded-lg brand-bg px-4 py-2 text-xs font-medium text-white"
              >
                Sign in with Google
              </button>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <KeyRound className="h-4 w-4 text-slate-600" />
            How Pilot Logins Work
          </div>
          <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1.5 leading-relaxed">
            <li>Passwords are hashed securely on the server—no plaintext passwords are ever stored in code or shown back.</li>
            <li>Use the table below while signed in as <strong>Pilot Admin</strong> to assign individual passwords for <strong>ASO, CSE, and Warehouse</strong>.</li>
            <li>When moving to full enterprise scale later, enable <strong>Email/Password</strong> in Firebase Console or migrate to Cloudflare D1.</li>
          </ol>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden md:col-span-2">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-slate-600" />
              Individual Team Login Accounts &amp; Role Mapping
            </div>
            <span className="text-[11px] text-slate-500">{roleAccounts.length} mapped accounts</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">Staff Name</th>
                  <th className="py-2.5 px-3 text-left font-medium">Role &amp; Warehouse</th>
                  <th className="py-2.5 px-3 text-left font-medium">Login Email</th>
                  <th className="py-2.5 px-3 text-left font-medium">Bound Device</th>
                  {canManagePilotPasswords && (
                    <th className="py-2.5 px-3 text-left font-medium min-w-[230px]">Set Pilot Password</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roleAccounts.map((acc) => {
                  const pUser = pilotUsersList.find((u) => u.email.toLowerCase() === acc.email.toLowerCase());
                  const isFieldBoundRole = acc.role === 'aso' || acc.role === 'cse' || acc.role === 'employee';
                  return (
                    <tr key={`${acc.email}-${acc.position}`} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{acc.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">{acc.position} · {getDefaultRouteForRole(acc.role)}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-700 font-medium">{getRoleLabel(acc.role)}</div>
                        {acc.role === 'warehouse' && (
                          <div className="mt-1">
                            {canManagePilotPasswords ? (
                              <select
                                value={draftWarehouses[acc.email] || pUser?.warehouseId || acc.assignedWarehouseId || data.warehouses[0]?.id || ''}
                                onChange={(e) =>
                                  setDraftWarehouses((prev) => ({ ...prev, [acc.email]: e.target.value }))
                                }
                                aria-label={`Warehouse for ${acc.email}`}
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                              >
                                {data.warehouses.map((w) => (
                                  <option key={w.id} value={w.id}>{w.name}</option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-[11px] text-slate-500">
                                {data.warehouses.find((w) => w.id === (pUser?.warehouseId || acc.assignedWarehouseId))?.name || 'Unassigned'}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-blue-800">{acc.email}</td>
                      <td className="py-2.5 px-3">
                        {!isFieldBoundRole ? (
                          <span className="text-[11px] text-slate-400">Multi-device allowed</span>
                        ) : pUser?.hasBoundDevice ? (
                          <div className="space-y-1">
                            <div className="text-[11px] font-medium text-emerald-700">
                              {pUser.boundDeviceLabel || 'Bound device'}
                            </div>
                            {canManagePilotPasswords && (
                              <button
                                type="button"
                                disabled={revokingEmail === acc.email}
                                onClick={() => handleRevokeDevice(acc.email)}
                                className="rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                {revokingEmail === acc.email ? 'Revoking...' : 'Revoke Device'}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500">Not bound yet</span>
                        )}
                      </td>
                      {canManagePilotPasswords && (
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="password"
                              placeholder={pUser ? 'New pwd (optional)' : 'Set pwd (8+ chars)'}
                              value={draftPasswords[acc.email] || ''}
                              onChange={(e) =>
                                setDraftPasswords((prev) => ({ ...prev, [acc.email]: e.target.value }))
                              }
                              aria-label={`Set password for ${acc.email}`}
                              className="w-36 rounded-md border border-slate-300 px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              disabled={savingEmail === acc.email}
                              onClick={() => handleSetPilotPassword(acc)}
                              className="rounded-md brand-bg px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
                            >
                              {savingEmail === acc.email ? '...' : 'Save'}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 md:col-span-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Database className="h-4 w-4 text-slate-600" />
            Workspace Data Utilities
          </div>
          <p className="text-xs text-slate-600">
            Clear dummy operational records (orders, attendance, visits, expenses, QRC tickets) to start live clean — or reload sample data for testing. Masters, employees, logins, and branding are preserved when clearing.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                void refreshWorkspace();
                notify('Refreshed live data from server.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh from Server
            </button>
            {currentRole === 'admin' && (
              <button
                type="button"
                disabled={clearing}
                onClick={handleClearOperational}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {clearing ? 'Clearing...' : 'Clear Sample / Operational Data'}
              </button>
            )}
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="inline-flex items-center gap-1.5 rounded-lg brand-bg px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${seeding ? 'animate-spin' : ''}`} />
              {seeding ? 'Seeding...' : 'Reload Sample Demo Data'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetDemoData();
                notify('Local demo data reset.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Local Cache
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
