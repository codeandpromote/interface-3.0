'use client';

import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useAppData } from '@/lib/store';
import { formatIndianDate, todayIsoDate } from '@/lib/domain';
import { DataToolbar, triggerCsvDownload } from '../DataToolbar';
import { useToast } from '../ToastProvider';

export function HolidaysView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [editing, setEditing] = useState<{ id?: string; name: string; date: string } | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name.trim() || !editing.date) return;
    updateState((prev) => ({
      ...prev,
      holidays: editing.id
        ? prev.holidays.map((h) => (h.id === editing.id ? { ...h, name: editing.name.trim(), date: editing.date } : h))
        : [...prev.holidays, { id: `hol-${Date.now().toString(36)}`, name: editing.name.trim(), date: editing.date }],
    }));
    notify('Holiday saved.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit Holiday' : 'Create Holiday'}</h1>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">Save</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Cancel</button>
          </div>
        </div>
        <div className="max-w-md rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Holiday Name *</span>
            <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Date *</span>
            <input type="date" required value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
          </label>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Holiday"
        subtitle="Annual company holiday calendar visible in the field mobile PWA"
        onCreateNew={() => setEditing({ name: '', date: todayIsoDate() })}
        onExportCsv={() => triggerCsvDownload('holidays.csv', ['#', 'Holiday Name', 'Date'], data.holidays.map((h, i) => [i + 1, h.name, formatIndianDate(h.date)]))}
      />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Holiday Name</th>
              <th className="py-2.5 px-3 text-left font-medium">Date</th>
              <th className="py-2.5 px-3 text-right font-medium w-16">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.holidays.map((h, i) => (
              <tr key={h.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(h)} className="font-medium text-blue-700 hover:underline">{h.name}</button>
                </td>
                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">{formatIndianDate(h.date)}</td>
                <td className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    aria-label={`Delete ${h.name}`}
                    onClick={() => updateState((p) => ({ ...p, holidays: p.holidays.filter((x) => x.id !== h.id) }))}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function NoticesView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [editing, setEditing] = useState<{ id?: string; subject: string; fromDate: string; toDate: string; details: string } | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.subject.trim() || !editing.details.trim()) return;
    updateState((prev) => ({
      ...prev,
      notices: editing.id
        ? prev.notices.map((n) => (n.id === editing.id ? { ...n, ...editing } : n))
        : [{ id: `not-${Date.now().toString(36)}`, ...editing, createdAt: todayIsoDate() }, ...prev.notices],
    }));
    notify('Notice published to team.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit Notice' : 'Create Notice'}</h1>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">Publish</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Cancel</button>
          </div>
        </div>
        <div className="max-w-xl rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Subject *</span>
            <input required value={editing.subject} onChange={(e) => setEditing({ ...editing, subject: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-700 space-y-1">
              <span>Applicable From Date *</span>
              <input type="date" required value={editing.fromDate} onChange={(e) => setEditing({ ...editing, fromDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
            </label>
            <label className="block text-xs font-medium text-slate-700 space-y-1">
              <span>Applicable To Date *</span>
              <input type="date" required value={editing.toDate} onChange={(e) => setEditing({ ...editing, toDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Details *</span>
            <textarea required rows={4} value={editing.details} onChange={(e) => setEditing({ ...editing, details: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Notice"
        subtitle="Circulars and operational announcements broadcast to field employees"
        onCreateNew={() => setEditing({ subject: '', fromDate: todayIsoDate(), toDate: todayIsoDate(), details: '' })}
        onExportCsv={() => triggerCsvDownload('notices.csv', ['#', 'From', 'To', 'Subject', 'Details'], data.notices.map((n, i) => [i + 1, formatIndianDate(n.fromDate), formatIndianDate(n.toDate), n.subject, n.details]))}
      />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">From Date</th>
              <th className="py-2.5 px-3 text-left font-medium">To Date</th>
              <th className="py-2.5 px-3 text-left font-medium">Subject</th>
              <th className="py-2.5 px-3 text-left font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.notices.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                  No notices published yet. Click <strong>Create New</strong> to send an announcement.
                </td>
              </tr>
            ) : (
              data.notices.map((n, i) => (
                <tr key={n.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-700">{formatIndianDate(n.fromDate)}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-700">{formatIndianDate(n.toDate)}</td>
                  <td className="py-2.5 px-3">
                    <button type="button" onClick={() => setEditing(n)} className="font-medium text-blue-700 hover:underline text-left">{n.subject}</button>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 max-w-md">{n.details}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ExpenseTypesView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [editing, setEditing] = useState<{ id?: string; name: string; serialNo: number; description: string } | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name.trim()) return;
    updateState((prev) => ({
      ...prev,
      expenseTypes: editing.id
        ? prev.expenseTypes.map((t) => (t.id === editing.id ? { ...t, ...editing } : t))
        : [...prev.expenseTypes, { id: `exp-${Date.now().toString(36)}`, ...editing }],
    }));
    notify('Expense Type saved.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit Expense Type' : 'Create Expense Type'}</h1>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">Save</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Cancel</button>
          </div>
        </div>
        <div className="max-w-lg rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Name *</span>
            <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Serial No. *</span>
            <input type="number" required value={editing.serialNo} onChange={(e) => setEditing({ ...editing, serialNo: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
          </label>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Description *</span>
            <textarea required rows={3} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Expense Type"
        subtitle="Categories for employee expenses during official client visits"
        onCreateNew={() => setEditing({ name: '', serialNo: data.expenseTypes.length + 1, description: '' })}
        onExportCsv={() => triggerCsvDownload('expense-types.csv', ['#', 'Expense Type', 'Description'], data.expenseTypes.map((e, i) => [i + 1, e.name, e.description]))}
      />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Expense Type</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.expenseTypes.map((t, i) => (
              <tr key={t.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(t)} className="font-medium text-blue-700 hover:underline">{t.name}</button>
                </td>
                <td className="py-2.5 px-3 text-slate-600">{t.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
