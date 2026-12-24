'use client';

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, RefreshCw, Users, UserCheck, ClipboardCheck, Layers } from 'lucide-react';
import { useAppData } from '@/lib/store';
import { deriveDailyAttendance, formatIndianDate, roundNum } from '@/lib/domain';

export function DashboardView({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { data, todayIst, syncStatus, isSyncing, refreshWorkspace, currentRole, currentWarehouseId } = useAppData();
  const [stockTypeFilter, setStockTypeFilter] = useState<'TATA TISCON' | 'TISCON SUPERLINKS'>('TATA TISCON');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const activeDate = selectedDate || todayIst;

  const metrics = useMemo(() => {
    const daily = deriveDailyAttendance(data.employees, data.attendance, activeDate);
    const totalEmployees = daily.total;
    const activeEmployees = daily.present;

    const confirmedOrders = data.orders.filter(
      (o) =>
        o.status === 'CONFIRMED' ||
        o.status === 'PARTIAL LOADING' ||
        o.status === 'LOADING' ||
        o.status === 'PARTIAL LOADED' ||
        o.status === 'LOADED'
    );
    const confirmedTmt = roundNum(
      confirmedOrders.reduce((acc, o) => acc + o.tmtWeightMt, 0),
      2
    );
    const confirmedSl = roundNum(
      confirmedOrders.reduce((acc, o) => acc + o.superlinksBundles, 0),
      0
    );

    const dateOrders = data.orders.filter((o) => o.orderDate === activeDate);
    const dateOrderedCount = dateOrders.filter((o) => o.status === 'ORDERED').length;

    const tmtStockTotal = roundNum(
      data.warehouseStocks
        .filter((s) => s.productTypeName === 'TATA TISCON')
        .reduce((acc, s) => acc + s.quantity, 0),
      2
    );
    const slStockTotal = roundNum(
      data.warehouseStocks
        .filter((s) => s.productTypeName === 'TISCON SUPERLINKS')
        .reduce((acc, s) => acc + s.quantity, 0),
      0
    );

    const stockProducts = data.products
      .filter((p) => p.typeName === stockTypeFilter)
      .map((p) => {
        const south = data.warehouseStocks.find(
          (s) => s.warehouseId === 'south' && s.productId === p.id
        )?.quantity ?? 0;
        const north = data.warehouseStocks.find(
          (s) => s.warehouseId === 'north' && s.productId === p.id
        )?.quantity ?? 0;
        return {
          productId: p.id,
          name: p.name,
          uom: p.uom,
          south: roundNum(south, 2),
          north: roundNum(north, 2),
        };
      });

    const orderSummary = data.products
      .filter((p) => p.typeName === stockTypeFilter)
      .map((p) => {
        let ordered = 0;
        let confirmed = 0;
        for (const o of data.orders) {
          const line = o.items.find((i) => i.productId === p.id);
          if (!line) continue;
          if (o.status === 'ORDERED') ordered += line.orderedQty;
          if (
            o.status === 'CONFIRMED' ||
            o.status === 'PARTIAL LOADING' ||
            o.status === 'LOADING' ||
            o.status === 'PARTIAL LOADED' ||
            o.status === 'LOADED'
          ) {
            confirmed += line.orderedQty;
          }
        }
        return {
          productId: p.id,
          name: p.name,
          uom: p.uom,
          ordered: roundNum(ordered, 2),
          confirmed: roundNum(confirmed, 2),
        };
      });

    return {
      daily,
      totalEmployees,
      activeEmployees,
      dateOrderedCount,
      confirmedTmt,
      confirmedSl,
      tmtStockTotal,
      slStockTotal,
      stockProducts,
      orderSummary,
    };
  }, [data, stockTypeFilter, activeDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Home Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Date-wise attendance ({formatIndianDate(activeDate)}), warehouse stock, and live order pipeline. Auto-resets daily at 12:00 AM IST.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            <input
              type="date"
              value={activeDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Dashboard date"
              className="font-mono text-xs bg-transparent focus:outline-none"
            />
          </label>
          {activeDate !== todayIst && (
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-slate-50"
            >
              Today (IST)
            </button>
          )}
          <button
            type="button"
            onClick={() => void refreshWorkspace()}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Syncing...' : syncStatus === 'live' ? 'Refresh Live' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('employee')}
          className="text-left rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Employees</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {metrics.totalEmployees}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Assigned across WB clusters</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance-details')}
          className="text-left rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Present ({formatIndianDate(activeDate)})</span>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {metrics.activeEmployees}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {metrics.daily.absent} absent · {metrics.daily.onDuty} on duty
            {metrics.daily.autoClosed > 0 ? ` · ${metrics.daily.autoClosed} auto-closed` : ''}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('confirmed-order')}
          className="text-left rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Order Confirmed</span>
            <ClipboardCheck className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-lg font-semibold text-slate-900 font-mono tabular-nums leading-tight">
            {metrics.confirmedTmt.toLocaleString('en-IN')} MT
          </p>
          <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
            Superlinks · {metrics.confirmedSl.toLocaleString('en-IN')} Bundles
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(currentRole === 'warehouse' && currentWarehouseId ? `stock-${currentWarehouseId}` : `stock-${data.warehouses[0]?.id || 'south'}`)}
          className="text-left rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {currentRole === 'warehouse' && currentWarehouseId
                ? `${data.warehouses.find((w) => w.id === currentWarehouseId)?.name || 'Assigned Warehouse'} Stock`
                : 'Warehouse Stock'}
            </span>
            <Layers className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 text-lg font-semibold text-slate-900 font-mono tabular-nums leading-tight">
            {metrics.tmtStockTotal.toLocaleString('en-IN')} MT
          </p>
          <p className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
            Superlinks · {metrics.slStockTotal.toLocaleString('en-IN')} Bundles
          </p>
        </button>
      </div>

      {/* Interactive Product Type Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(['TATA TISCON', 'TISCON SUPERLINKS'] as const).map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => setStockTypeFilter(pt)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                stockTypeFilter === pt
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {pt === 'TATA TISCON' ? 'TATA TISCON (MT)' : 'TISCON SUPERLINKS (Bundles)'}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">
          {data.qrcTickets.filter((t) => t.status === 'OPEN').length} open QRC ticket(s) ·{' '}
          {data.orders.filter((o) => o.status === 'ORDERED').length} order(s) awaiting confirmation
          {metrics.dateOrderedCount > 0 ? ` (${metrics.dateOrderedCount} on ${formatIndianDate(activeDate)})` : ''}
        </span>
      </div>

      {/* 3-Column Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Date-wise Attendance Panel */}
        <section className="lg:col-span-4 rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col max-h-[380px]">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Attendance ({formatIndianDate(activeDate)})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance-details')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              View report
            </button>
          </div>
          <div className="overflow-y-auto divide-y divide-slate-100">
            {metrics.daily.rows.map(({ employee: emp, status, record, onDuty, autoCheckedOut, markedAbsentAutoCheckout }) => (
              <div key={emp.id} className="flex items-center justify-between px-4 py-2 text-xs">
                <div className="min-w-0 pr-2">
                  <p className="font-medium text-slate-800 truncate">{emp.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {emp.positionName}
                    {record ? ` · ${record.startTime.slice(0, 5)}–${record.endTime ? record.endTime.slice(0, 5) : 'On Duty'}` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`font-semibold ${
                      status === 'Present' ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {status === 'Present' ? (onDuty ? 'On Duty' : 'Present') : 'Absent'}
                  </span>
                  {markedAbsentAutoCheckout ? (
                    <p className="text-[10px] font-semibold text-red-700">2W Auto-closed (Absent)</p>
                  ) : autoCheckedOut ? (
                    <p className="text-[10px] font-medium text-amber-700">Auto-closed 12 AM</p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Stock Products Panel */}
        <section className="lg:col-span-4 rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col max-h-[380px]">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-semibold text-slate-900">Stock Products</h2>
            <span className="text-[11px] text-slate-500">
              {stockTypeFilter === 'TATA TISCON' ? 'MT' : 'Bundles'}
            </span>
          </div>
          <div className="overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 px-3 text-left font-medium">Product</th>
                  <th className="py-2 px-3 text-right font-medium">South</th>
                  <th className="py-2 px-3 text-right font-medium">North</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.stockProducts.map((row) => (
                  <tr key={row.productId} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-slate-800">{row.name}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.south.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.north.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Order Products Panel */}
        <section className="lg:col-span-4 rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col max-h-[380px]">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-semibold text-slate-900">Order Products</h2>
            <button
              type="button"
              onClick={() => onNavigate('order')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Manage
            </button>
          </div>
          <div className="overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 px-3 text-left font-medium">Product</th>
                  <th className="py-2 px-3 text-right font-medium">Ordered</th>
                  <th className="py-2 px-3 text-right font-medium">Confirmed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.orderSummary.map((row) => (
                  <tr key={row.productId} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-amber-700">{row.name}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.ordered.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                      {row.confirmed.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* South vs North Warehouse Chart */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              South vs. North Warehouse Stock — {stockTypeFilter}
            </h2>
            <p className="text-xs text-slate-500">
              Visual balance across sizes ({stockTypeFilter === 'TATA TISCON' ? 'Metric Tons' : 'Bundles'})
            </p>
          </div>
        </div>
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={metrics.stockProducts} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#E2E8F0' }}
              />
              <Bar dataKey="south" name="South Warehouse" fill="#1B2464" radius={[4, 4, 0, 0]} />
              <Bar dataKey="north" name="North Warehouse" fill="#EBA321" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
