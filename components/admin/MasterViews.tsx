'use client';

import React, { useMemo, useState } from 'react';
import { Trash2, X, QrCode } from 'lucide-react';
import { useAppData } from '@/lib/store';
import { ChannelPartner, Employee, PartnerCategory, Position } from '@/lib/types';
import { todayIsoDate, validateIndianPhone, validatePinCode } from '@/lib/domain';
import { DataToolbar, triggerCsvDownload } from '../DataToolbar';
import { MiniQrCell, QRPosterModal } from '../QRPosterModal';
import { PositionPicklistModal } from '../PositionPicklistModal';
import { useToast } from '../ToastProvider';

export function PositionsView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [showFilter, setShowFilter] = useState(true);
  const [searchBy, setSearchBy] = useState<'name' | 'employee'>('name');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Partial<Position> | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.positions
      .map((p) => {
        const assigned = data.employees
          .filter((e) => e.positionId === p.id)
          .map((e) => e.name)
          .join(', ');
        return { ...p, assigned };
      })
      .filter((r) => {
        if (!q) return true;
        return searchBy === 'name'
          ? r.name.toLowerCase().includes(q)
          : r.assigned.toLowerCase().includes(q);
      });
  }, [data.positions, data.employees, searchBy, query]);

  const savePosition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim()) {
      notify('Position name is required.', 'error');
      return;
    }
    updateState((prev) => {
      if (editing.id) {
        return {
          ...prev,
          positions: prev.positions.map((p) =>
            p.id === editing.id
              ? {
                  ...p,
                  name: editing.name!.trim(),
                  serialNo: Number(editing.serialNo || 0),
                  description: editing.description?.trim() || '',
                }
              : p
          ),
        };
      }
      const next: Position = {
        id: `pos-${Date.now().toString(36)}`,
        name: editing.name!.trim(),
        serialNo: Number(editing.serialNo || prev.positions.length + 1),
        description: editing.description?.trim() || '',
      };
      return { ...prev, positions: [...prev.positions, next] };
    });
    notify(editing.id ? 'Position updated.' : 'Position created.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={savePosition} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">
            {editing.id ? 'Edit Position' : 'Create Position'}
          </h1>
          <div className="flex items-center gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">
              {editing.id ? 'Update' : 'Create'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
          </div>
        </div>
        <div className="max-w-xl space-y-4 bg-white rounded-lg border border-slate-200 p-5">
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Name *</span>
            <input
              required
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Position Type Name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Serial No. *</span>
            <input
              type="number"
              required
              value={editing.serialNo ?? 0}
              onChange={(e) => setEditing({ ...editing, serialNo: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Description *</span>
            <textarea
              required
              rows={3}
              value={editing.description || ''}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              placeholder="Position Type Description"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Position"
        subtitle="Manage organizational roles and assigned field officers"
        onCreateNew={() => setEditing({ name: '', serialNo: data.positions.length + 1, description: '' })}
        showFilter={showFilter}
        onToggleFilter={() => setShowFilter((s) => !s)}
        csvTemplateHeaders={['Name', 'SerialNo', 'Description']}
        csvTemplateSample={[['ASM 15', '16', 'Area Sales Manager — East']]}
        onUploadRows={(csvRows) => {
          updateState((prev) => ({
            ...prev,
            positions: [
              ...prev.positions,
              ...csvRows
                .filter((r) => r.Name)
                .map((r, i) => ({
                  id: `pos-csv-${Date.now()}-${i}`,
                  name: r.Name,
                  serialNo: Number(r.SerialNo || prev.positions.length + i + 1),
                  description: r.Description || r.Name,
                })),
            ],
          }));
          notify(`Imported ${csvRows.length} position row(s).`);
        }}
        onExportCsv={() =>
          triggerCsvDownload(
            'positions.csv',
            ['#', 'Position', 'Employee', 'Description'],
            rows.map((r, i) => [i + 1, r.name, r.assigned, r.description])
          )
        }
      />

      {showFilter && (
        <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-700 space-y-1">
            <span className="block font-medium">Search By</span>
            <select
              value={searchBy}
              onChange={(e) => setSearchBy(e.target.value as 'name' | 'employee')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]"
            >
              <option value="name">Position Name</option>
              <option value="employee">Employee Name</option>
            </select>
          </label>
          <label className="text-xs text-slate-700 space-y-1 flex-1 min-w-[200px]">
            <span className="block font-medium">Value</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter positions..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]"
            />
          </label>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Position</th>
              <th className="py-2.5 px-3 text-left font-medium">Employee</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => setEditing(r)}
                    className="font-medium text-blue-700 hover:underline text-left"
                  >
                    {r.name}
                  </button>
                </td>
                <td className="py-2.5 px-3 text-slate-700">{r.assigned || '—'}</td>
                <td className="py-2.5 px-3 text-xs text-slate-500">{r.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function EmployeesView() {
  const { data, updateState, getConfigValue } = useAppData();
  const { notify } = useToast();
  const [showFilter, setShowFilter] = useState(true);
  const [searchBy, setSearchBy] = useState<'name' | 'position' | 'phone'>('name');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Partial<Employee> | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.employees.filter((emp) => {
      if (!q) return true;
      if (searchBy === 'name') return emp.name.toLowerCase().includes(q);
      if (searchBy === 'position') return emp.positionName.toLowerCase().includes(q);
      return emp.phone.includes(q);
    });
  }, [data.employees, searchBy, query]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim()) return notify('Employee name is required.', 'error');
    if (!validateIndianPhone(editing.phone || '')) return notify('Enter a valid 10-digit contact number.', 'error');
    if (editing.pinCode && !validatePinCode(editing.pinCode)) return notify('PIN code must be 6 digits.', 'error');

    const pos = data.positions.find((p) => p.id === editing.positionId) || data.positions[0];
    const dist = data.districts.find((d) => d.id === editing.districtId) || data.districts[0];

    updateState((prev) => {
      const record: Employee = {
        id: editing.id || `emp-${Date.now().toString(36)}`,
        name: editing.name!.trim(),
        code: editing.code?.trim() || `AK-${prev.employees.length + 101}`,
        department: editing.department?.trim() || getConfigValue('DEFAULT_DEPARTMENT', 'AKSPL'),
        positionId: pos.id,
        positionName: pos.name,
        leaderName: editing.leaderName?.trim() || 'Admin',
        email: editing.email?.trim() || '',
        phone: editing.phone!.trim(),
        altPhone: editing.altPhone?.trim() || '',
        districtId: dist.id,
        districtName: dist.name,
        address: editing.address?.trim() || '',
        city: editing.city?.trim() || '',
        landmark: editing.landmark?.trim() || '',
        pinCode: editing.pinCode?.trim() || '700001',
        geoLat: Number(editing.geoLat || 22.5726),
        geoLng: Number(editing.geoLng || 88.3639),
        territories: editing.territories || [dist.name],
        role: editing.role || 'employee',
        assignedWarehouseId: editing.role === 'warehouse' ? editing.assignedWarehouseId || prev.warehouses[0]?.id : undefined,
        active: editing.active ?? true,
        todayStatus: editing.todayStatus || 'Absent',
      };
      return {
        ...prev,
        employees: editing.id
          ? prev.employees.map((x) => (x.id === editing.id ? record : x))
          : [...prev.employees, record],
      };
    });
    notify(editing.id ? 'Employee updated.' : 'Employee created.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">
            {editing.id ? 'Edit Employee' : 'Create Employee'}
          </h1>
          <div className="flex items-center gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">
              {editing.id ? 'Update' : 'Create'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Employee Details</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Name *</span>
                <input required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Department *</span>
                <input required value={editing.department || getConfigValue('DEFAULT_DEPARTMENT', 'AKSPL')} onChange={(e) => setEditing({ ...editing, department: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Employee Code</span>
                <input value={editing.code || ''} onChange={(e) => setEditing({ ...editing, code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Contact Number (10 digits) *</span>
                <input required maxLength={10} value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Position *</span>
                <select value={editing.positionId || data.positions[0]?.id} onChange={(e) => setEditing({ ...editing, positionId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  {data.positions.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Alternate Contact Number</span>
                <input maxLength={10} value={editing.altPhone || ''} onChange={(e) => setEditing({ ...editing, altPhone: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Leader</span>
                <input value={editing.leaderName || 'Admin'} onChange={(e) => setEditing({ ...editing, leaderName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Email ID (Login Email)</span>
                <input type="email" value={editing.email || ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Login Role *</span>
                <select
                  value={editing.role || 'employee'}
                  onChange={(e) => setEditing({ ...editing, role: e.target.value as Employee['role'] })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="admin">Admin (Full Portal)</option>
                  <option value="aso">ASO (Area Sales Officer)</option>
                  <option value="cse">CSE (Civil Site Engineer)</option>
                  <option value="warehouse">Warehouse &amp; Dispatch</option>
                  <option value="employee">Field Staff (ASM / General)</option>
                </select>
              </label>
              {editing.role === 'warehouse' && (
                <label className="text-xs font-medium text-slate-700 space-y-1">
                  <span>Assigned Warehouse *</span>
                  <select
                    value={editing.assignedWarehouseId || data.warehouses[0]?.id || ''}
                    onChange={(e) => setEditing({ ...editing, assignedWarehouseId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {data.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.active ?? true}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 accent-[#1B2464]"
                />
                <span>Active account (can sign in)</span>
              </label>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Employee Address &amp; Territory</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>District *</span>
                <select value={editing.districtId || data.districts[0]?.id} onChange={(e) => setEditing({ ...editing, districtId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  {data.districts.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-medium text-slate-700 space-y-1">
                  <span>Geo Latitude</span>
                  <input type="number" step="0.0001" value={editing.geoLat ?? 22.5726} onChange={(e) => setEditing({ ...editing, geoLat: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </label>
                <label className="text-xs font-medium text-slate-700 space-y-1">
                  <span>Geo Longitude</span>
                  <input type="number" step="0.0001" value={editing.geoLng ?? 88.3639} onChange={(e) => setEditing({ ...editing, geoLng: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </label>
              </div>
              <label className="text-xs font-medium text-slate-700 space-y-1 md:col-span-2">
                <span>Address (Area / Street)</span>
                <textarea rows={2} value={editing.address || ''} onChange={(e) => setEditing({ ...editing, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>City / Town / Village</span>
                <input value={editing.city || ''} onChange={(e) => setEditing({ ...editing, city: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>PIN Code (6 digits)</span>
                <input maxLength={6} value={editing.pinCode || ''} onChange={(e) => setEditing({ ...editing, pinCode: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </label>
            </div>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Employee"
        subtitle="Field sales managers, technical engineers, and branch officers"
        onCreateNew={() => setEditing({ department: getConfigValue('DEFAULT_DEPARTMENT', 'AKSPL'), positionId: data.positions[0]?.id, districtId: data.districts[0]?.id })}
        showFilter={showFilter}
        onToggleFilter={() => setShowFilter((s) => !s)}
        csvTemplateHeaders={['Name', 'Code', 'Position', 'Phone', 'Email', 'District']}
        csvTemplateSample={[['Suman Das', 'AK-125', 'ASM 1', '9830001122', 'suman@akspl.in', 'North 24 PGS']]}
        onUploadRows={(rows) => {
          updateState((prev) => ({
            ...prev,
            employees: [
              ...prev.employees,
              ...rows
                .filter((r) => r.Name && validateIndianPhone(r.Phone || ''))
                .map((r, i) => {
                  const pos = prev.positions.find((p) => p.name === r.Position) || prev.positions[0];
                  const dist = prev.districts.find((d) => d.name === r.District) || prev.districts[0];
                  return {
                    id: `emp-csv-${Date.now()}-${i}`,
                    name: r.Name,
                    code: r.Code || `AK-${prev.employees.length + i + 101}`,
                    department: 'AKSPL',
                    positionId: pos.id,
                    positionName: pos.name,
                    leaderName: 'Admin',
                    email: r.Email || '',
                    phone: r.Phone,
                    altPhone: '',
                    districtId: dist.id,
                    districtName: dist.name,
                    address: '',
                    city: dist.name,
                    landmark: '',
                    pinCode: '700001',
                    geoLat: 22.5726,
                    geoLng: 88.3639,
                    territories: [dist.name],
                    role: 'employee' as const,
                    active: true,
                    todayStatus: 'Absent' as const,
                  };
                }),
            ],
          }));
          notify('Employee CSV imported.');
        }}
        onExportCsv={() =>
          triggerCsvDownload(
            'employees.csv',
            ['#', 'Name', 'Code', 'Position', 'Leader', 'Contact', 'District', 'Status'],
            filtered.map((e, i) => [i + 1, e.name, e.code, e.positionName, e.leaderName, e.phone, e.districtName, e.todayStatus])
          )
        }
      />

      {showFilter && (
        <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-700 space-y-1">
            <span className="block font-medium">Search By</span>
            <select value={searchBy} onChange={(e) => setSearchBy(e.target.value as 'name' | 'position' | 'phone')} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]">
              <option value="name">Employee Name</option>
              <option value="position">Position</option>
              <option value="phone">Contact Number</option>
            </select>
          </label>
          <label className="text-xs text-slate-700 space-y-1 flex-1 min-w-[200px]">
            <span className="block font-medium">Value</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search employees..." className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]" />
          </label>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Employee Name</th>
              <th className="py-2.5 px-3 text-left font-medium">Position</th>
              <th className="py-2.5 px-3 text-left font-medium">Lead Name</th>
              <th className="py-2.5 px-3 text-left font-medium">Contact Number</th>
              <th className="py-2.5 px-3 text-left font-medium">District</th>
              <th className="py-2.5 px-3 text-left font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((emp, i) => (
              <tr key={emp.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(emp)} className="font-medium text-blue-700 hover:underline text-left">
                    {emp.name}
                  </button>
                </td>
                <td className="py-2.5 px-3 text-slate-700">{emp.positionName}</td>
                <td className="py-2.5 px-3 text-slate-600">{emp.leaderName}</td>
                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">{emp.phone}</td>
                <td className="py-2.5 px-3 text-slate-600">{emp.districtName}</td>
                <td className={`py-2.5 px-3 text-xs font-semibold ${emp.todayStatus === 'Present' ? 'text-emerald-700' : 'text-red-600'}`}>
                  {emp.todayStatus}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function StatesView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [editing, setEditing] = useState<{ id?: string; name: string; description: string } | null>(null);
  const [q, setQ] = useState('');

  const rows = data.states.filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase()));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name.trim()) return;
    updateState((prev) => ({
      ...prev,
      states: editing.id
        ? prev.states.map((s) => (s.id === editing.id ? { ...s, name: editing.name.trim().toUpperCase(), description: editing.description.trim() } : s))
        : [...prev.states, { id: `st-${Date.now().toString(36)}`, name: editing.name.trim().toUpperCase(), description: editing.description.trim() }],
    }));
    notify('State saved.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit State' : 'Create State'}</h1>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">Save</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Cancel</button>
          </div>
        </div>
        <div className="max-w-lg rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>State Name *</span>
            <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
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
        title="State"
        subtitle="Operational states & regions"
        onCreateNew={() => setEditing({ name: '', description: '' })}
        onExportCsv={() => triggerCsvDownload('states.csv', ['#', 'State', 'Description'], rows.map((r, i) => [i + 1, r.name, r.description]))}
      />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search state..." className="no-print w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">State</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(r)} className="font-medium text-blue-700 hover:underline">{r.name}</button>
                </td>
                <td className="py-2.5 px-3 text-slate-600">{r.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DistrictsView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [editing, setEditing] = useState<{ id?: string; stateId: string; name: string; description: string } | null>(null);
  const [q, setQ] = useState('');

  const rows = data.districts.filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase()) || d.stateName.toLowerCase().includes(q.toLowerCase()));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name.trim()) return;
    const st = data.states.find((s) => s.id === editing.stateId) || data.states[0];
    updateState((prev) => ({
      ...prev,
      districts: editing.id
        ? prev.districts.map((d) => (d.id === editing.id ? { ...d, stateId: st.id, stateName: st.name, name: editing.name.trim(), description: editing.description.trim() } : d))
        : [...prev.districts, { id: `d-${Date.now().toString(36)}`, stateId: st.id, stateName: st.name, name: editing.name.trim(), description: editing.description.trim() }],
    }));
    notify('District saved.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit District' : 'Create District'}</h1>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">Save</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Cancel</button>
          </div>
        </div>
        <div className="max-w-lg rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>State *</span>
            <select value={editing.stateId} onChange={(e) => setEditing({ ...editing, stateId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              {data.states.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>District Name *</span>
            <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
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
        title="District"
        subtitle="Territory districts mapped to operational states"
        onCreateNew={() => setEditing({ stateId: data.states[1]?.id || data.states[0]?.id || '', name: '', description: '' })}
        csvTemplateHeaders={['State', 'Name', 'Description']}
        csvTemplateSample={[['WEST BENGAL', 'Howrah', 'Howrah distributor cluster']]}
        onUploadRows={(csvRows) => {
          updateState((prev) => ({
            ...prev,
            districts: [
              ...prev.districts,
              ...csvRows
                .filter((r) => r.Name)
                .map((r, i) => {
                  const st = prev.states.find((s) => s.name === (r.State || '').toUpperCase()) || prev.states[0];
                  return { id: `d-csv-${Date.now()}-${i}`, stateId: st.id, stateName: st.name, name: r.Name, description: r.Description || r.Name };
                }),
            ],
          }));
          notify('District CSV imported.');
        }}
        onExportCsv={() => triggerCsvDownload('districts.csv', ['#', 'State', 'District', 'Description'], rows.map((r, i) => [i + 1, r.stateName, r.name, r.description]))}
      />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search district or state..." className="no-print w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">District</th>
              <th className="py-2.5 px-3 text-left font-medium">State</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(r)} className="font-medium text-blue-700 hover:underline">{r.name}</button>
                </td>
                <td className="py-2.5 px-3 text-xs text-slate-600">{r.stateName}</td>
                <td className="py-2.5 px-3 text-xs text-slate-500">{r.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PartnerTypesView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [editing, setEditing] = useState<{ id?: string; name: string; serialNo: number; description: string } | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name.trim()) return;
    updateState((prev) => ({
      ...prev,
      partnerTypes: editing.id
        ? prev.partnerTypes.map((p) => (p.id === editing.id ? { ...p, ...editing, name: editing.name.trim(), description: editing.description.trim() } : p))
        : [...prev.partnerTypes, { id: `pt-${Date.now().toString(36)}`, name: editing.name.trim(), serialNo: Number(editing.serialNo || 0), description: editing.description.trim() }],
    }));
    notify('Channel Partner Type saved.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit Partner Type' : 'Create Partner Type'}</h1>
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
        title="Channel Partner Type"
        subtitle="Dealer, Sub Dealer, Engineer, Mason, IHB, SBP, and Office classifications"
        onCreateNew={() => setEditing({ name: '', serialNo: data.partnerTypes.length + 1, description: '' })}
        onExportCsv={() => triggerCsvDownload('partner-types.csv', ['#', 'Type', 'Description'], data.partnerTypes.map((p, i) => [i + 1, p.name, p.description]))}
      />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Channel Partner Type</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.partnerTypes.map((pt, i) => (
              <tr key={pt.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(pt)} className="font-medium text-blue-700 hover:underline">{pt.name}</button>
                </td>
                <td className="py-2.5 px-3 text-slate-600">{pt.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ChannelPartnersView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [showFilter, setShowFilter] = useState(true);
  const [typeFilter, setTypeFilter] = useState('All');
  const [searchBy, setSearchBy] = useState<'code' | 'name' | 'phone'>('name');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Partial<ChannelPartner> | null>(null);
  const [qrPartner, setQrPartner] = useState<ChannelPartner | null>(null);
  const [picklistOpen, setPicklistOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.channelPartners.filter((cp) => {
      if (typeFilter !== 'All' && cp.typeName !== typeFilter) return false;
      if (!q) return true;
      if (searchBy === 'code') return cp.code.toLowerCase().includes(q);
      if (searchBy === 'phone') return cp.phone.includes(q);
      return cp.name.toLowerCase().includes(q) || cp.proprietorName.toLowerCase().includes(q);
    });
  }, [data.channelPartners, typeFilter, searchBy, query]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim()) return notify('Partner name is required.', 'error');
    if (!validateIndianPhone(editing.phone || '')) return notify('Enter a valid 10-digit contact number.', 'error');

    const pt = data.partnerTypes.find((p) => p.id === editing.typeId) || data.partnerTypes[0];
    const dist = data.districts.find((d) => d.id === editing.districtId) || data.districts[0];

    const record: ChannelPartner = {
      id: editing.id || `cp-${Date.now().toString(36)}`,
      name: editing.name!.trim(),
      code: editing.code?.trim().toUpperCase() || `AK${Math.floor(100 + Math.random() * 899)}`,
      typeId: pt.id,
      typeName: pt.name,
      category: (editing.category || 'Verified') as PartnerCategory,
      assignedEmployeeIds: editing.assignedEmployeeIds || [],
      assignedLabels: editing.assignedLabels || [],
      proprietorName: editing.proprietorName?.trim() || '',
      phone: editing.phone!.trim(),
      altPhone: editing.altPhone?.trim() || '',
      districtId: dist.id,
      districtName: dist.name,
      block: editing.block?.trim() || '',
      address: editing.address?.trim() || '',
      city: editing.city?.trim() || '',
      pinCode: editing.pinCode?.trim() || '',
      landmark: editing.landmark?.trim() || '',
      addedOn: editing.addedOn || todayIsoDate(),
      addedBy: editing.addedBy || 'Admin',
      geoLat: typeof editing.geoLat === 'number' && Number.isFinite(editing.geoLat) ? editing.geoLat : undefined,
      geoLng: typeof editing.geoLng === 'number' && Number.isFinite(editing.geoLng) ? editing.geoLng : undefined,
    };

    updateState((prev) => ({
      ...prev,
      channelPartners: editing.id
        ? prev.channelPartners.map((cp) => (cp.id === editing.id ? record : cp))
        : [record, ...prev.channelPartners],
    }));
    notify(editing.id ? 'Channel Partner updated.' : 'Channel Partner created with QR code.');
    setEditing(null);
  };

  const handleDelete = (id: string) => {
    updateState((prev) => ({
      ...prev,
      channelPartners: prev.channelPartners.filter((cp) => cp.id !== id),
    }));
    notify('Channel Partner removed.', 'info');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">
            {editing.id ? `Edit Partner — ${editing.name}` : 'Create Channel Partner'}
          </h1>
          <div className="flex items-center gap-2">
            {editing.id && editing.code && (
              <button
                type="button"
                onClick={() => setQrPartner(editing as ChannelPartner)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <QrCode className="h-3.5 w-3.5" /> View QR
              </button>
            )}
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">
              {editing.id ? 'Update' : 'Create'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            {editing.id && (
              <button
                type="button"
                onClick={() => handleDelete(editing.id!)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Channel Partner Details</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Partner Name *</span>
                <input required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Channel Partner Type *</span>
                <select value={editing.typeId || data.partnerTypes[0]?.id} onChange={(e) => setEditing({ ...editing, typeId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  {data.partnerTypes.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Partner Code (used in QR URL)</span>
                <input value={editing.code || ''} onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })} placeholder="e.g. ANI087" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Category *</span>
                <select value={editing.category || 'Verified'} onChange={(e) => setEditing({ ...editing, category: e.target.value as PartnerCategory })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  <option value="Verified">Verified</option>
                  <option value="Proposed">Proposed</option>
                </select>
              </label>
              <div className="md:col-span-2 text-xs font-medium text-slate-700 space-y-1">
                <span className="block">Assigned Position / Employee (QR Ticket Recipients) *</span>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={(editing.assignedLabels || []).join(', ') || 'None selected'}
                    className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => setPicklistOpen(true)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 shrink-0"
                  >
                    Select
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Address &amp; Proprietor</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Proprietor Name *</span>
                <input required value={editing.proprietorName || ''} onChange={(e) => setEditing({ ...editing, proprietorName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Contact Number (10 digits) *</span>
                <input required maxLength={10} value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Alternate Contact Number</span>
                <input maxLength={10} value={editing.altPhone || ''} onChange={(e) => setEditing({ ...editing, altPhone: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>District *</span>
                <select value={editing.districtId || data.districts[0]?.id} onChange={(e) => setEditing({ ...editing, districtId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  {data.districts.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Block *</span>
                <input required value={editing.block || ''} onChange={(e) => setEditing({ ...editing, block: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>City / Town / Village</span>
                <input value={editing.city || ''} onChange={(e) => setEditing({ ...editing, city: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1 md:col-span-2">
                <span>Address</span>
                <textarea rows={2} value={editing.address || ''} onChange={(e) => setEditing({ ...editing, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>PIN Code</span>
                <input maxLength={6} value={editing.pinCode || ''} onChange={(e) => setEditing({ ...editing, pinCode: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
              </label>
              <label className="text-xs font-medium text-slate-700 space-y-1">
                <span>Landmark</span>
                <input value={editing.landmark || ''} onChange={(e) => setEditing({ ...editing, landmark: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">Partner GPS Location (100 m Visit Geofence)</p>
                    <p className="text-[11px] text-slate-500">Field staff can only mark visits within 100 meters of these coordinates.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!navigator.geolocation) return notify('GPS is not supported on this browser.', 'error');
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          setEditing((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  geoLat: Number(pos.coords.latitude.toFixed(6)),
                                  geoLng: Number(pos.coords.longitude.toFixed(6)),
                                }
                              : prev
                          );
                          notify('Captured current GPS coordinates.');
                        },
                        () => notify('Could not read GPS location. Enter coordinates manually.', 'error'),
                        { enableHighAccuracy: true, timeout: 10000 }
                      );
                    }}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                  >
                    Use Current GPS
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-slate-700 space-y-1">
                    <span>Latitude</span>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="e.g. 22.842800"
                      value={editing.geoLat ?? ''}
                      onChange={(e) =>
                        setEditing({ ...editing, geoLat: e.target.value ? Number(e.target.value) : undefined })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700 space-y-1">
                    <span>Longitude</span>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="e.g. 88.655200"
                      value={editing.geoLng ?? ''}
                      onChange={(e) =>
                        setEditing({ ...editing, geoLng: e.target.value ? Number(e.target.value) : undefined })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

        {picklistOpen && (
          <PositionPicklistModal
            employees={data.employees}
            selectedIds={editing.assignedEmployeeIds || []}
            onClose={() => setPicklistOpen(false)}
            onSave={(ids, labels) => {
              setEditing({ ...editing, assignedEmployeeIds: ids, assignedLabels: labels });
              setPicklistOpen(false);
            }}
          />
        )}
        <QRPosterModal partner={qrPartner} onClose={() => setQrPartner(null)} />
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Channel Partner"
        subtitle="Verified partners auto-generate QR codes linked to the customer service request form"
        onCreateNew={() => setEditing({ typeId: data.partnerTypes[0]?.id, districtId: data.districts[0]?.id, category: 'Verified', assignedEmployeeIds: [], assignedLabels: [] })}
        showFilter={showFilter}
        onToggleFilter={() => setShowFilter((s) => !s)}
        csvTemplateHeaders={['Name', 'Code', 'Proprietor', 'Phone', 'District', 'Block']}
        csvTemplateSample={[['Demo Steel', 'DEM101', 'A. Roy', '9830001122', 'North 24 PGS', 'Habra - I']]}
        uploadPartnerTypes={data.partnerTypes.map((p) => p.name)}
        onUploadPartnerRows={(rows, partnerType) => {
          updateState((prev) => {
            const pt = prev.partnerTypes.find((p) => p.name === partnerType) || prev.partnerTypes[0];
            const additions = rows
              .filter((r) => r.Name && validateIndianPhone(r.Phone || ''))
              .map((r, i) => {
                const dist = prev.districts.find((d) => d.name === r.District) || prev.districts[0];
                return {
                  id: `cp-csv-${Date.now()}-${i}`,
                  name: r.Name,
                  code: (r.Code || `AK${Date.now().toString().slice(-4)}${i}`).toUpperCase(),
                  typeId: pt.id,
                  typeName: pt.name,
                  category: 'Verified' as PartnerCategory,
                  assignedEmployeeIds: [],
                  assignedLabels: [],
                  proprietorName: r.Proprietor || r.Name,
                  phone: r.Phone,
                  altPhone: '',
                  districtId: dist.id,
                  districtName: dist.name,
                  block: r.Block || '',
                  address: '',
                  city: '',
                  pinCode: '',
                  landmark: '',
                  addedOn: todayIsoDate(),
                  addedBy: 'CSV Upload',
                };
              });
            return { ...prev, channelPartners: [...additions, ...prev.channelPartners] };
          });
          notify('Channel Partner CSV uploaded.');
        }}
        onExportCsv={() =>
          triggerCsvDownload(
            'channel-partners.csv',
            ['#', 'Name', 'Code', 'Type', 'Category', 'Assigned', 'Proprietor', 'Phone', 'District', 'Block'],
            filtered.map((c, i) => [i + 1, c.name, c.code, c.typeName, c.category, c.assignedLabels.join('; '), c.proprietorName, c.phone, c.districtName, c.block])
          )
        }
      />

      {showFilter && (
        <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-700 space-y-1">
            <span className="block font-medium">Partner Type</span>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]">
              <option value="All">All Types</option>
              {data.partnerTypes.map((p) => (
                <option key={p.id} value={p.name}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-700 space-y-1">
            <span className="block font-medium">Search By</span>
            <select value={searchBy} onChange={(e) => setSearchBy(e.target.value as 'code' | 'name' | 'phone')} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]">
              <option value="name">Partner Name</option>
              <option value="code">Partner Code</option>
              <option value="phone">Contact Number</option>
            </select>
          </label>
          <label className="text-xs text-slate-700 space-y-1 flex-1 min-w-[200px]">
            <span className="block font-medium">Value</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search partners..." className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]" />
          </label>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Channel Partner</th>
              <th className="py-2.5 px-3 text-left font-medium">Code</th>
              <th className="py-2.5 px-3 text-left font-medium">Type</th>
              <th className="py-2.5 px-3 text-left font-medium">Assigned Employee</th>
              <th className="py-2.5 px-3 text-left font-medium">Proprietor</th>
              <th className="py-2.5 px-3 text-left font-medium">Contact</th>
              <th className="py-2.5 px-3 text-left font-medium">District / Block</th>
              <th className="py-2.5 px-3 text-center font-medium">QR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((cp, i) => (
              <tr key={cp.id} className="hover:bg-slate-50 align-middle">
                <td className="py-2.5 px-3 font-mono text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(cp)} className="font-medium text-blue-700 hover:underline text-left">
                    {cp.name}
                  </button>
                  <p className="text-[11px] text-slate-500">{cp.category}</p>
                </td>
                <td className="py-2.5 px-3 font-mono text-slate-700">{cp.code}</td>
                <td className="py-2.5 px-3 text-slate-700">{cp.typeName}</td>
                <td className="py-2.5 px-3 text-slate-600 max-w-[200px]">
                  {cp.assignedLabels.join(', ') || 'Unassigned'}
                </td>
                <td className="py-2.5 px-3 text-slate-700">{cp.proprietorName}</td>
                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">{cp.phone}</td>
                <td className="py-2.5 px-3 text-slate-600">
                  {cp.districtName}
                  {cp.block ? ` · ${cp.block}` : ''}
                </td>
                <td className="py-2 px-3 text-center">
                  <MiniQrCell code={cp.code} onClick={() => setQrPartner(cp)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <QRPosterModal partner={qrPartner} onClose={() => setQrPartner(null)} />
    </div>
  );
}
