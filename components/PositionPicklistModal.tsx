'use client';

import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Employee } from '@/lib/types';

interface PositionPicklistModalProps {
  employees: Employee[];
  selectedIds: string[];
  onClose: () => void;
  onSave: (ids: string[], labels: string[]) => void;
}

export function PositionPicklistModal({
  employees,
  selectedIds,
  onClose,
  onSave,
}: PositionPicklistModalProps) {
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<string[]>(selectedIds);

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees
      .map((emp) => ({
        id: emp.id,
        label: `${emp.positionName} (${emp.name})`,
        sub: emp.districtName,
      }))
      .filter((o) => !q || o.label.toLowerCase().includes(q) || o.sub.toLowerCase().includes(q));
  }, [employees, query]);

  const toggle = (id: string) => {
    setDraft((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleConfirm = () => {
    const labels = draft
      .map((id) => {
        const emp = employees.find((e) => e.id === id);
        return emp ? `${emp.positionName} (${emp.name})` : '';
      })
      .filter(Boolean);
    onSave(draft, labels);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Assign Position / Employee</h3>
            <p className="text-xs text-slate-500">
              {draft.length} selected — QR feedback tickets will route to these employees
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="rounded-lg brand-bg px-3.5 py-1.5 text-xs font-medium text-white"
            >
              Select ({draft.length})
            </button>
          </div>
        </div>

        <div className="p-3 border-b border-slate-200 bg-slate-50">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search position or employee name..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-300"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-y-auto divide-y divide-slate-100 flex-1">
          {options.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">No matching employees found.</div>
          ) : (
            options.map((opt) => {
              const checked = draft.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-slate-50 min-h-[44px]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(opt.id)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#1B2464]"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-sm text-slate-900">{opt.label}</span>
                    <span className="ml-2 text-xs text-slate-500">· {opt.sub}</span>
                  </div>
                </label>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
