'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  MapPin,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { useAppData } from '@/lib/store';
import { deriveDailyAttendance, formatIndianDate, isFreshTicket, todayIsoDate } from '@/lib/domain';
import { ModeOfService, QrcTicket } from '@/lib/types';
import { DataToolbar, triggerCsvDownload } from '../DataToolbar';
import { GoogleMapsTracker, MapMarkerItem } from '../GoogleMapsTracker';
import { useToast } from '../ToastProvider';

function ImagePreviewModal({
  title,
  src,
  onClose,
}: {
  title: string;
  src: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image preview"
            className="p-1 text-slate-500 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4 bg-slate-100 flex items-center justify-center">
          <img
            src={src}
            alt={title}
            className="max-h-[60vh] w-auto rounded-lg border border-slate-200 object-contain"
          />
        </div>
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <a
            href={src}
            download={`${title.toLowerCase().replace(/\s+/g, '-')}.jpg`}
            className="inline-flex items-center gap-1.5 rounded-lg brand-bg px-3.5 py-1.5 text-xs font-medium text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Download Image
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function CurrentLocationView() {
  const { data, todayIst } = useAppData();
  const [showFilter, setShowFilter] = useState(true);
  const [selectedEmpId, setSelectedEmpId] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [onlyCheckedIn, setOnlyCheckedIn] = useState(false);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const activeDate = selectedDate || todayIst;

  const pinRows = useMemo(() => {
    const daily = deriveDailyAttendance(data.employees, data.attendance, activeDate);
    const pool =
      selectedEmpId === 'all'
        ? daily.rows
        : daily.rows.filter((r) => r.employee.id === selectedEmpId);

    return pool
      .filter((r) => !onlyCheckedIn || r.status === 'Present')
      .map((row) => {
        const emp = row.employee;
        const att = row.record;
        const lastPt = att?.routePoints?.[att.routePoints.length - 1];
        const hasTodayPing = emp.lastPingDate === activeDate && Number.isFinite(emp.lastPingLat) && Number.isFinite(emp.lastPingLng);
        const lat = hasTodayPing
          ? (emp.lastPingLat as number)
          : lastPt?.lat ?? (att ? att.startLat : emp.geoLat);
        const lng = hasTodayPing
          ? (emp.lastPingLng as number)
          : lastPt?.lng ?? (att ? att.startLng : emp.geoLng);
        const source: 'gps' | 'approx' | 'base' = hasTodayPing
          ? emp.locationSource || 'gps'
          : lastPt?.source
            ? lastPt.source
            : att?.locationSource
              ? att.locationSource
              : 'base';
        const timestamp = hasTodayPing
          ? `${formatIndianDate(activeDate)} · ${emp.lastPingTime}`
          : lastPt
            ? `${formatIndianDate(activeDate)} · ${lastPt.timestamp}`
            : undefined;
        const statusLabel =
          row.status === 'Present'
            ? row.onDuty
              ? 'On Duty'
              : row.autoCheckedOut
                ? 'Auto Checked Out'
                : 'Checked Out'
            : 'Absent';
        return {
          emp,
          status: row.status,
          statusLabel,
          lat,
          lng,
          source,
          timestamp,
          hasLiveCoords: Number.isFinite(lat) && Number.isFinite(lng) && (hasTodayPing || Boolean(att)),
        };
      });
  }, [data.employees, data.attendance, selectedEmpId, activeDate, onlyCheckedIn]);

  const markers: MapMarkerItem[] = useMemo(
    () =>
      pinRows
        .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
        .map((r) => ({
          id: r.emp.id,
          lat: r.lat,
          lng: r.lng,
          title: r.emp.name,
          subtitle: `${r.emp.positionName} · ${r.statusLabel} (${r.source === 'gps' ? 'Live GPS' : r.source === 'approx' ? 'Approx' : 'Base Territory'})`,
          timestamp: r.timestamp,
          phone: r.emp.phone,
          kind: r.status === 'Present' ? 'attendance' : 'employee',
          badge: r.emp.name.slice(0, 1).toUpperCase(),
        })),
    [pinRows]
  );

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Current Location"
        subtitle="Interactive OpenStreetMap locator showing date-wise check-in status and honest GPS source"
        showFilter={showFilter}
        onToggleFilter={() => setShowFilter((s) => !s)}
      />

      {showFilter && (
        <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Employee</span>
            <select
              value={selectedEmpId}
              onChange={(e) => {
                setSelectedEmpId(e.target.value);
                setSelectedMarkerId(e.target.value === 'all' ? null : e.target.value);
              }}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-w-[210px] min-h-[38px]"
            >
              <option value="all">All Employees</option>
              {data.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.positionName})
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Date (IST)</span>
            <input
              type="date"
              value={activeDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
            />
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyCheckedIn}
              onChange={(e) => setOnlyCheckedIn(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#1B2464]"
            />
            <span>Checked-in only</span>
          </label>
          {activeDate !== todayIst && (
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-blue-700 hover:bg-slate-100"
            >
              Today (IST)
            </button>
          )}
        </div>
      )}

      <GoogleMapsTracker
        markers={markers}
        heightClass="h-[460px]"
        selectedMarkerId={selectedMarkerId}
        onSelectMarker={setSelectedMarkerId}
        emptyText={
          onlyCheckedIn
            ? `No employees checked in on ${formatIndianDate(activeDate)}. Uncheck "Checked-in only" to view base territory pins.`
            : 'No employee coordinates found for this filter.'
        }
      />

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium">Employee</th>
              <th className="py-2.5 px-3 text-left font-medium">Status ({formatIndianDate(activeDate)})</th>
              <th className="py-2.5 px-3 text-left font-medium">Location Source</th>
              <th className="py-2.5 px-3 text-left font-medium">Last Ping</th>
              <th className="py-2.5 px-3 text-left font-medium">Coordinates</th>
              <th className="py-2.5 px-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pinRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-500">
                  No staff match this filter for {formatIndianDate(activeDate)}.
                </td>
              </tr>
            ) : (
              pinRows.map((r) => (
                <tr
                  key={r.emp.id}
                  onClick={() => setSelectedMarkerId(r.emp.id)}
                  className={`cursor-pointer ${
                    selectedMarkerId === r.emp.id ? 'bg-amber-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2 px-3">
                    <p className="font-semibold text-slate-900">{r.emp.name}</p>
                    <p className="text-[11px] text-slate-500">{r.emp.positionName}</p>
                  </td>
                  <td className="py-2 px-3">
                    <span
                      className={`font-semibold ${
                        r.status === 'Present' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {r.statusLabel}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    {r.source === 'gps'
                      ? 'Live Device GPS'
                      : r.source === 'approx'
                        ? 'Approximate (GPS denied)'
                        : 'Base Territory (no check-in)'}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                    {r.timestamp || '—'}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                    {Number.isFinite(r.lat) && Number.isFinite(r.lng)
                      ? `${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}`
                      : '—'}
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    <a
                      href={`https://www.google.com/maps?q=${r.lat},${r.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline"
                    >
                      Google Maps <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RouteDrawView() {
  const { data } = useAppData();
  const defaultAttendance = data.attendance.find((a) => a.routePoints.length >= 2) || data.attendance[0];
  const [showFilter, setShowFilter] = useState(true);
  const [empId, setEmpId] = useState(defaultAttendance?.employeeId || 'all');
  const [date, setDate] = useState(defaultAttendance?.date || todayIsoDate());
  const [applied, setApplied] = useState({
    empId: defaultAttendance?.employeeId || 'all',
    date: defaultAttendance?.date || todayIsoDate(),
  });
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);

  const record = useMemo(
    () =>
      data.attendance.find((a) => a.employeeId === applied.empId && a.date === applied.date) ||
      null,
    [data.attendance, applied]
  );

  const markers: MapMarkerItem[] = useMemo(() => {
    if (!record) return [];
    return record.routePoints.map((pt, idx) => ({
      id: `rt-${idx}`,
      lat: pt.lat,
      lng: pt.lng,
      title: pt.partnerName || pt.label,
      subtitle: pt.partnerType ? `${pt.partnerType}` : pt.kind === 'attendance' ? 'Attendance On' : 'Ping',
      timestamp: pt.timestamp,
      phone: pt.phone,
      kind: pt.kind === 'attendance' ? 'attendance' : 'visit',
    }));
  }, [record]);

  const visitCount = record ? record.routePoints.filter((p) => p.kind === 'visit').length : 0;

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Route Draw"
        subtitle="Daily GPS trail replay with client check-in timeline and computed route distance"
        showFilter={showFilter}
        onToggleFilter={() => setShowFilter((s) => !s)}
      />

      {showFilter && (
        <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Employee</span>
            <select
              value={empId}
              onChange={(e) => setEmpId(e.target.value)}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-w-[220px] min-h-[38px]"
            >
              <option value="">Select Employee</option>
              {data.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.positionName})
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setApplied({ empId, date });
              setSelectedMarkerId(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 min-h-[38px]"
          >
            <Search className="h-3.5 w-3.5" />
            Search
          </button>
          <div className="ml-auto flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
            <span>Available logs:</span>
            {data.attendance.slice(0, 3).map((att) => (
              <button
                key={att.id}
                type="button"
                onClick={() => {
                  setEmpId(att.employeeId);
                  setDate(att.date);
                  setApplied({ empId: att.employeeId, date: att.date });
                }}
                className="rounded border border-slate-200 bg-white px-2 py-1 text-slate-700 hover:bg-slate-100"
              >
                {att.employeeName} · {formatIndianDate(att.date)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8">
          <GoogleMapsTracker
            markers={markers}
            routePoints={record?.routePoints || []}
            heightClass="h-[460px]"
            selectedMarkerId={selectedMarkerId}
            onSelectMarker={setSelectedMarkerId}
            emptyText="Select an employee and date with attendance data to plot their route."
          />
        </div>

        {/* Summary panel matching PDF p.49 */}
        <aside className="lg:col-span-4 rounded-lg border border-slate-800 bg-slate-900 text-slate-100 p-4 flex flex-col max-h-[460px]">
          <div className="border-b border-slate-700 pb-3">
            <p className="text-sm font-semibold text-amber-400">
              {record ? record.employeeName : 'No route selected'}
            </p>
            {record?.autoCheckedOut && (
              <p className={`text-[11px] font-medium mt-0.5 ${record.markedAbsentAutoCheckout ? 'text-red-300' : 'text-amber-200'}`}>
                {record.markedAbsentAutoCheckout
                  ? 'Auto Checked Out at 12:00 AM IST — Marked Absent (2 Wheeler)'
                  : 'Auto Checked Out at 12:00 AM IST'}
              </p>
            )}
            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-slate-400">Date</dt>
                <dd className="font-mono tabular-nums text-white mt-0.5">
                  {formatIndianDate(applied.date)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Total Visits</dt>
                <dd className="font-mono tabular-nums text-white mt-0.5">{visitCount}</dd>
              </div>
              <div>
                <dt className="text-slate-400">GPS Distance</dt>
                <dd className="font-mono tabular-nums text-white mt-0.5">
                  {record ? `${record.gpsDistanceKm.toFixed(3)} km` : '0 km'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex-1 overflow-y-auto pt-2.5 space-y-2">
            {!record || record.routePoints.length === 0 ? (
              <p className="text-xs text-slate-400">No tracked stops for this employee and date.</p>
            ) : (
              record.routePoints.map((pt, idx) => {
                const isSelected = selectedMarkerId === `rt-${idx}`;
                return (
                  <div
                    key={`${pt.timestamp}-${idx}`}
                    onClick={() => setSelectedMarkerId(`rt-${idx}`)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && setSelectedMarkerId(`rt-${idx}`)}
                    className={`rounded-md p-2 text-xs leading-snug transition-colors cursor-pointer ${
                      isSelected ? 'bg-slate-800 ring-1 ring-amber-400' : 'hover:bg-slate-800/70'
                    }`}
                  >
                    <p
                      className={`font-mono font-semibold ${
                        pt.kind === 'attendance'
                          ? 'text-emerald-400'
                          : pt.kind === 'visit'
                            ? 'text-amber-300'
                            : 'text-sky-300'
                      }`}
                    >
                      {pt.timestamp} - {pt.kind === 'attendance' ? 'Attendance On' : pt.kind === 'visit' ? 'VISIT' : pt.label}
                    </p>
                    {pt.partnerName && (
                      <p className="font-medium text-white mt-0.5">{pt.partnerName}</p>
                    )}
                    {pt.partnerType && <p className="text-slate-300">{pt.partnerType}</p>}
                    {pt.phone && <p className="text-slate-400 font-mono">{pt.phone}</p>}
                    <a
                      href={`https://www.google.com/maps?q=${pt.lat},${pt.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-sky-400 hover:underline mt-1"
                    >
                      View on Google Maps <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export function AttendanceDetailsView() {
  const { data, todayIst } = useAppData();
  const [showFilter, setShowFilter] = useState(true);
  const [empId, setEmpId] = useState('all');
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState(todayIst);
  const [preview, setPreview] = useState<{ title: string; src: string } | null>(null);

  const filtered = useMemo(
    () =>
      data.attendance.filter((a) => {
        if (empId !== 'all' && a.employeeId !== empId) return false;
        if (fromDate && a.date < fromDate) return false;
        if (toDate && a.date > toDate) return false;
        return true;
      }),
    [data.attendance, empId, fromDate, toDate]
  );

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Attendance Details"
        subtitle="Daily shift timestamps, vehicle type, odometer readings, GPS distance & photo verification"
        showFilter={showFilter}
        onToggleFilter={() => setShowFilter((s) => !s)}
        onExportCsv={() =>
          triggerCsvDownload(
            'attendance-details.csv',
            [
              '#',
              'Date',
              'Employee',
              'Position',
              'Start Time',
              'End Time',
              'Vehicle Type',
              'Odo Start',
              'Odo End',
              'Odo Distance (km)',
              'GPS Distance (km)',
              'Start Location',
              'End Location',
            ],
            filtered.map((a, i) => [
              i + 1,
              formatIndianDate(a.date),
              a.employeeName,
              a.positionName,
              a.startTime,
              a.endTime || '-',
              a.vehicleType,
              a.startOdometer ?? '',
              a.endOdometer ?? '',
              a.odometerDistanceKm ?? '',
              a.gpsDistanceKm,
              `https://www.google.com/maps?q=${a.startLat},${a.startLng}`,
              a.endLat && a.endLng ? `https://www.google.com/maps?q=${a.endLat},${a.endLng}` : '',
            ])
          )
        }
      />

      {showFilter && (
        <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Employee</span>
            <select
              value={empId}
              onChange={(e) => setEmpId(e.target.value)}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-w-[190px] min-h-[38px]"
            >
              <option value="all">All Employees</option>
              {data.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>From Date</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
            />
          </label>
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>To Date</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
            />
          </label>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-2.5 text-left font-medium">#</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Date</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Employee</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Position</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Start</th>
              <th className="py-2.5 px-2.5 text-left font-medium">End</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Vehicle</th>
              <th className="py-2.5 px-2.5 text-right font-medium">Odo Start</th>
              <th className="py-2.5 px-2.5 text-right font-medium">Odo End</th>
              <th className="py-2.5 px-2.5 text-right font-medium">Odo km</th>
              <th className="py-2.5 px-2.5 text-right font-medium">GPS km</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Locations</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Odo Photos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={13} className="py-8 text-center text-sm text-slate-500">
                  No attendance records match this date range.
                </td>
              </tr>
            ) : (
              filtered.map((a, i) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-2.5 font-mono text-slate-500">{i + 1}.</td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                    {formatIndianDate(a.date)}
                  </td>
                  <td className="py-2.5 px-2.5 font-medium text-slate-900 whitespace-nowrap">
                    {a.employeeName}
                  </td>
                  <td className="py-2.5 px-2.5 text-slate-600 whitespace-nowrap">{a.positionName}</td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums">{a.startTime}</td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums">
                    <div>{a.endTime || 'On Duty'}</div>
                    {a.markedAbsentAutoCheckout ? (
                      <span className="font-sans text-[10px] font-semibold text-red-700">Absent (2W Auto-closed)</span>
                    ) : a.autoCheckedOut ? (
                      <span className="font-sans text-[10px] font-medium text-amber-700">Auto-closed 12 AM</span>
                    ) : null}
                  </td>
                  <td className="py-2.5 px-2.5 text-slate-600 whitespace-nowrap">{a.vehicleType}</td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                    {a.startOdometer ?? '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                    {a.endOdometer ?? '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-medium">
                    {a.odometerDistanceKm ?? '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                    {a.gpsDistanceKm.toFixed(3)}
                  </td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap space-x-2">
                    <a
                      href={`https://www.google.com/maps?q=${a.startLat},${a.startLng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                    >
                      <MapPin className="h-3 w-3" /> Start
                    </a>
                    {a.endLat !== null && a.endLng !== null && (
                      <a
                        href={`https://www.google.com/maps?q=${a.endLat},${a.endLng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                      >
                        <MapPin className="h-3 w-3" /> End
                      </a>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap space-x-2">
                    {a.startOdoImage ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreview({
                            title: `${a.employeeName} Start Odometer`,
                            src: a.startOdoImage,
                          })
                        }
                        className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                      >
                        <Eye className="h-3 w-3" /> Start
                      </button>
                    ) : (
                      <span className="text-slate-400">No photo</span>
                    )}
                    {a.endOdoImage && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreview({
                            title: `${a.employeeName} End Odometer`,
                            src: a.endOdoImage,
                          })
                        }
                        className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                      >
                        <Eye className="h-3 w-3" /> End
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {preview && (
        <ImagePreviewModal
          title={preview.title}
          src={preview.src}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

export function NewPartnerDetailsView() {
  const { data, todayIst } = useAppData();
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState(todayIst);

  const rows = useMemo(
    () =>
      data.channelPartners.filter((cp) => {
        if (fromDate && cp.addedOn && cp.addedOn < fromDate) return false;
        if (toDate && cp.addedOn && cp.addedOn > toDate) return false;
        return cp.category === 'Proposed' || cp.addedOn >= fromDate;
      }),
    [data.channelPartners, fromDate, toDate]
  );

  return (
    <div className="space-y-4">
      <DataToolbar
        title="New Channel Partner Details"
        subtitle="Proposed and newly onboarded partners added via field app or admin portal"
        onExportCsv={() =>
          triggerCsvDownload(
            'new-channel-partners.csv',
            ['#', 'Added On', 'Channel Partner Name', 'Mobile No.', 'Type', 'Category', 'Added By'],
            rows.map((r, i) => [
              i + 1,
              formatIndianDate(r.addedOn),
              r.name,
              r.phone,
              r.typeName,
              r.category,
              r.addedBy,
            ])
          )
        }
      />

      <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>From Date</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
          />
        </label>
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>To Date</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
          />
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Added On</th>
              <th className="py-2.5 px-3 text-left font-medium">Channel Partner Name</th>
              <th className="py-2.5 px-3 text-left font-medium">Mobile No.</th>
              <th className="py-2.5 px-3 text-left font-medium">Type</th>
              <th className="py-2.5 px-3 text-left font-medium">Category</th>
              <th className="py-2.5 px-3 text-left font-medium">Added By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  No new partners recorded in this range.
                </td>
              </tr>
            ) : (
              rows.map((cp, i) => (
                <tr key={cp.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                  <td className="py-2.5 px-3 font-mono text-xs tabular-nums">
                    {formatIndianDate(cp.addedOn) || '—'}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{cp.name}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">{cp.phone}</td>
                  <td className="py-2.5 px-3 text-slate-600">{cp.typeName}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-xs font-semibold ${
                        cp.category === 'Proposed' ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {cp.category}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{cp.addedBy}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function VisitDetailsView() {
  const { data, todayIst } = useAppData();
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState(todayIst);

  const rows = useMemo(
    () =>
      data.visits.filter((v) => {
        if (fromDate && v.visitDate < fromDate) return false;
        if (toDate && v.visitDate > toDate) return false;
        return true;
      }),
    [data.visits, fromDate, toDate]
  );

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Visit Details"
        subtitle="Field check-ins with timestamps, GPS coordinates, and estimated tonnage demand"
        onExportCsv={() =>
          triggerCsvDownload(
            'visit-details.csv',
            ['#', 'Employee', 'Position', 'Partner', 'Type', 'Date', 'Time', 'Visit Location', 'Distance (m)', 'Geofence Verified', 'Est. MT', 'Notes'],
            rows.map((v, i) => [
              i + 1,
              v.employeeName,
              v.positionName,
              v.partnerName,
              v.partnerType,
              formatIndianDate(v.visitDate),
              v.visitTime,
              `https://www.google.com/maps?q=${v.lat},${v.lng}`,
              v.distanceMeters ?? '',
              v.geofenceVerified ? 'Yes (<=100m)' : 'No',
              v.tonnageEstimate,
              v.notes,
            ])
          )
        }
      />

      <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>Visit From Date</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
          />
        </label>
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>Visit To Date</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
          />
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-10">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Employee</th>
              <th className="py-2.5 px-3 text-left font-medium">Position</th>
              <th className="py-2.5 px-3 text-left font-medium">Partner Name</th>
              <th className="py-2.5 px-3 text-left font-medium">Type</th>
              <th className="py-2.5 px-3 text-left font-medium">Date</th>
              <th className="py-2.5 px-3 text-left font-medium">Time</th>
              <th className="py-2.5 px-3 text-left font-medium">Location &amp; Geofence</th>
              <th className="py-2.5 px-3 text-right font-medium">Est. MT</th>
              <th className="py-2.5 px-3 text-left font-medium">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-sm text-slate-500">
                  No field visits recorded in this date range.
                </td>
              </tr>
            ) : (
              rows.map((v, i) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-slate-500">{i + 1}.</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                    {v.employeeName}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{v.positionName}</td>
                  <td className="py-2.5 px-3 text-slate-800">{v.partnerName}</td>
                  <td className="py-2.5 px-3 text-slate-600">{v.partnerType}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                    {formatIndianDate(v.visitDate)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums">{v.visitTime}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <a
                      href={`https://www.google.com/maps?q=${v.lat},${v.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                    >
                      View Map <ExternalLink className="h-3 w-3" />
                    </a>
                    {typeof v.distanceMeters === 'number' && (
                      <div className={`text-[10px] font-medium ${v.geofenceVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {v.distanceMeters} m · {v.geofenceVerified ? 'Verified ≤100m' : 'Unverified'}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {v.tonnageEstimate || '—'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 max-w-xs">{v.notes || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ExpenseDetailsView() {
  const { data, todayIst, updateState } = useAppData();
  const { notify } = useToast();
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState(todayIst);
  const [preview, setPreview] = useState<{ title: string; src: string } | null>(null);

  const rows = useMemo(
    () =>
      data.expenses.filter((e) => {
        if (fromDate && e.date < fromDate) return false;
        if (toDate && e.date > toDate) return false;
        return true;
      }),
    [data.expenses, fromDate, toDate]
  );

  const totalAmount = rows.reduce((sum, r) => sum + r.amount, 0);

  const setStatus = (id: string, status: 'Approved' | 'Rejected') => {
    updateState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? { ...e, status } : e)),
    }));
    notify(`Expense marked ${status}.`);
  };

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Expense Details"
        subtitle="Field expense claims with receipt review and approval workflow"
        onExportCsv={() =>
          triggerCsvDownload(
            'expense-details.csv',
            ['#', 'Employee', 'Date', 'Expense Type', 'Amount (INR)', 'Status', 'Notes'],
            rows.map((r, i) => [
              i + 1,
              r.employeeName,
              formatIndianDate(r.date),
              r.expenseTypeName,
              r.amount,
              r.status,
              r.notes,
            ])
          )
        }
      />

      <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>From Date</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
            />
          </label>
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>To Date</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
            />
          </label>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Total Claimed</p>
          <p className="text-lg font-semibold font-mono tabular-nums text-slate-900">
            ₹{totalAmount.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Employee Name</th>
              <th className="py-2.5 px-3 text-left font-medium">Expense Date</th>
              <th className="py-2.5 px-3 text-left font-medium">Expense Type</th>
              <th className="py-2.5 px-3 text-right font-medium">Amount (₹)</th>
              <th className="py-2.5 px-3 text-left font-medium">Receipt</th>
              <th className="py-2.5 px-3 text-left font-medium">Status</th>
              <th className="py-2.5 px-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-sm text-slate-500">
                  No expenses submitted in this date range. Total: ₹0
                </td>
              </tr>
            ) : (
              rows.map((e, i) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{e.employeeName}</td>
                  <td className="py-2.5 px-3 font-mono text-xs tabular-nums">
                    {formatIndianDate(e.date)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{e.expenseTypeName}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                    ₹{e.amount.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-xs">
                    {e.receiptImage ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreview({ title: `${e.employeeName} Receipt`, src: e.receiptImage })
                        }
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                    ) : (
                      <span className="text-slate-400">None</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-xs font-semibold ${
                        e.status === 'Approved'
                          ? 'text-emerald-700'
                          : e.status === 'Rejected'
                            ? 'text-red-600'
                            : 'text-amber-700'
                      }`}
                    >
                      {e.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                    {e.status === 'Submitted' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setStatus(e.id, 'Approved')}
                          className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatus(e.id, 'Rejected')}
                          className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                        >
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-slate-400">Reviewed</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {preview && (
        <ImagePreviewModal
          title={preview.title}
          src={preview.src}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

export function QrcConnectView() {
  const { data, todayIst, updateState } = useAppData();
  const { notify } = useToast();
  const [filterMode, setFilterMode] = useState<'OPEN' | 'FRESH' | 'ATTENDED'>('OPEN');
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState(todayIst);
  const [resolving, setResolving] = useState<QrcTicket | null>(null);
  const [contactDate, setContactDate] = useState(todayIsoDate());
  const [modeOfService, setModeOfService] = useState<ModeOfService>('PHYSICAL');
  const [notes, setNotes] = useState('');

  const rows = useMemo(() => {
    return data.qrcTickets.filter((t) => {
      if (filterMode === 'OPEN') return t.status === 'OPEN';
      if (filterMode === 'FRESH') return isFreshTicket(t);
      if (t.status !== 'ATTENDED') return false;
      if (fromDate && t.date < fromDate) return false;
      if (toDate && t.date > toDate) return false;
      return true;
    });
  }, [data.qrcTickets, filterMode, fromDate, toDate]);

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolving) return;
    updateState((prev) => ({
      ...prev,
      qrcTickets: prev.qrcTickets.map((t) =>
        t.id === resolving.id
          ? {
              ...t,
              status: 'ATTENDED',
              contactDate,
              modeOfService,
              notes: notes.trim() || 'Resolved',
            }
          : t
      ),
    }));
    notify(`Ticket ${resolving.ticketNo} marked ATTENDED.`);
    setResolving(null);
    setNotes('');
  };

  return (
    <div className="space-y-4">
      <DataToolbar
        title="QRC Connect Details"
        subtitle="Customer QR scan tickets routed automatically to assigned dealer representatives"
        onExportCsv={() =>
          triggerCsvDownload(
            'qrc-connect.csv',
            [
              '#',
              'Date',
              'Days Open',
              'Status',
              'Name',
              'Contact Number',
              'Dealer',
              'District',
              'Service Required',
              'Assigned To',
              'Contact Date',
              'Mode Of Service',
              'Notes',
            ],
            rows.map((t, i) => [
              i + 1,
              formatIndianDate(t.date),
              t.daysOpen,
              t.status,
              t.name,
              t.contactNo,
              t.dealerName,
              t.districtName,
              t.serviceRequired || t.serviceType,
              t.assignedToNames.join(', '),
              t.contactDate ? formatIndianDate(t.contactDate) : '',
              t.modeOfService,
              t.notes,
            ])
          )
        }
      />

      <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>Search By</span>
          <select
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value as 'OPEN' | 'FRESH' | 'ATTENDED')}
            className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-w-[210px] min-h-[38px]"
          >
            <option value="OPEN">OPEN — Status</option>
            <option value="FRESH">Fresh — Last 5 Days</option>
            <option value="ATTENDED">ATTENDED — Resolved</option>
          </select>
        </label>
        {filterMode === 'ATTENDED' && (
          <>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>QRC From Date</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>QRC To Date</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]"
              />
            </label>
          </>
        )}
        <span className="ml-auto text-xs text-slate-500 font-mono tabular-nums">
          {rows.length} ticket(s)
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-2.5 text-left font-medium">#</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Date</th>
              <th className="py-2.5 px-2.5 text-right font-medium">Days</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Status</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Name</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Contact No.</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Dealer</th>
              <th className="py-2.5 px-2.5 text-left font-medium">District</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Service Required</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Assigned To</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Contact Date</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Mode</th>
              <th className="py-2.5 px-2.5 text-left font-medium">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={13} className="py-8 text-center text-sm text-slate-500">
                  No QR Connect tickets match this status.
                </td>
              </tr>
            ) : (
              rows.map((t, i) => (
                <tr
                  key={t.id}
                  className={t.status === 'OPEN' ? 'hover:bg-amber-50/40 cursor-pointer' : 'hover:bg-slate-50'}
                  onClick={() => {
                    if (t.status === 'OPEN') {
                      setResolving(t);
                      setContactDate(todayIsoDate());
                      setModeOfService('PHYSICAL');
                      setNotes('');
                    }
                  }}
                >
                  <td className="py-2.5 px-2.5 font-mono text-slate-500">{i + 1}.</td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                    {formatIndianDate(t.date)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">{t.daysOpen}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">
                    <span
                      className={`font-semibold ${
                        t.status === 'ATTENDED' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 font-medium text-slate-900 whitespace-nowrap">
                    {t.name}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                    {t.contactNo}
                  </td>
                  <td className="py-2.5 px-2.5 text-slate-700 min-w-[140px]">{t.dealerName}</td>
                  <td className="py-2.5 px-2.5 text-slate-600 whitespace-nowrap">{t.districtName}</td>
                  <td className="py-2.5 px-2.5 text-slate-700 min-w-[200px] max-w-[260px]">
                    <span className="font-medium text-slate-900">{t.serviceType}</span>
                    {t.serviceRequired ? ` — ${t.serviceRequired}` : ''}
                  </td>
                  <td className="py-2.5 px-2.5 text-slate-600 min-w-[130px]">
                    {t.assignedToNames.join(', ') || 'Unassigned'}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                    {t.contactDate ? formatIndianDate(t.contactDate) : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-slate-700 whitespace-nowrap">
                    {t.modeOfService || '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-slate-600 max-w-[180px]">
                    {t.notes || (t.status === 'OPEN' ? <span className="text-blue-700 underline">Resolve</span> : '—')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {resolving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleResolve}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Resolve Ticket {resolving.ticketNo}</h3>
                <p className="text-xs text-slate-500">
                  {resolving.name} · {resolving.dealerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResolving(null)}
                aria-label="Close resolution modal"
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">{resolving.serviceType}</p>
                <p className="mt-0.5">{resolving.serviceRequired || 'No additional details.'}</p>
                <p className="mt-1 font-mono text-slate-500">Phone: {resolving.contactNo}</p>
              </div>
              <label className="block text-xs font-medium text-slate-700 space-y-1">
                <span>Contact Date *</span>
                <input
                  type="date"
                  required
                  value={contactDate}
                  onChange={(e) => setContactDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700 space-y-1">
                <span>Mode of Service *</span>
                <select
                  value={modeOfService}
                  onChange={(e) => setModeOfService(e.target.value as ModeOfService)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="PHYSICAL">PHYSICAL</option>
                  <option value="ON CALL">ON CALL</option>
                  <option value="WHATSAPP">WHATSAPP</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-700 space-y-1">
                <span>Resolution Notes *</span>
                <textarea
                  required
                  rows={3}
                  placeholder="Enter visit outcome or service feedback..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResolving(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white"
              >
                Mark ATTENDED
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
