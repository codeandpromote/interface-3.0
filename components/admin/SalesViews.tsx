'use client';

import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Edit3, XCircle } from 'lucide-react';
import { useAppData } from '@/lib/store';
import { OrderRecord, ProductUom, WarehouseStock } from '@/lib/types';
import {
  applyLoadingTransition,
  carryForwardPartialOrder,
  completeLoadedTransition,
  computeOrderCompletionPct,
  confirmOrderTransition,
  DateFilterPreset,
  filterByDatePreset,
  formatIndianDate,
  rejectOrderTransition,
  roundNum,
  superlinksBundlesToMt,
  todayIsoDate,
  updateDispatchDetails,
} from '@/lib/domain';
import { DataToolbar, triggerCsvDownload } from '../DataToolbar';
import { useToast } from '../ToastProvider';

export function ProductTypesView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [editing, setEditing] = useState<{ id?: string; name: string; serialNo: number; description: string } | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name.trim()) return;
    updateState((prev) => ({
      ...prev,
      productTypes: editing.id
        ? prev.productTypes.map((p) => (p.id === editing.id ? { ...p, ...editing } : p))
        : [...prev.productTypes, { id: `prtype-${Date.now().toString(36)}`, ...editing }],
    }));
    notify('Product Type saved.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit Product Type' : 'Create Product Type'}</h1>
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
        title="Product Type"
        subtitle="Primary steel and structural stirrup lines"
        onCreateNew={() => setEditing({ name: '', serialNo: data.productTypes.length + 1, description: '' })}
        onExportCsv={() => triggerCsvDownload('product-types.csv', ['#', 'Product Type', 'Description'], data.productTypes.map((p, i) => [i + 1, p.name, p.description]))}
      />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Product Type</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.productTypes.map((pt, i) => (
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

export function ProductsView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [typeFilter, setTypeFilter] = useState('All');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<{ id?: string; typeId: string; name: string; uom: ProductUom; estKgPerUnit: number; description: string } | null>(null);

  const rows = data.products.filter((p) => {
    if (typeFilter !== 'All' && p.typeName !== typeFilter) return false;
    return !q || p.name.toLowerCase().includes(q.toLowerCase());
  });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name.trim()) return;
    const pt = data.productTypes.find((p) => p.id === editing.typeId) || data.productTypes[0];
    updateState((prev) => {
      const id = editing.id || `p-${Date.now().toString(36)}`;
      const product = { id, typeId: pt.id, typeName: pt.name, name: editing.name.trim(), uom: editing.uom, estKgPerUnit: Number(editing.estKgPerUnit || 1), description: editing.description.trim() };
      const nextProducts = editing.id
        ? prev.products.map((p) => (p.id === id ? product : p))
        : [...prev.products, product];
      // Auto-provision stock entries for every warehouse when creating a new SKU
      const nextStocks = editing.id
        ? prev.warehouseStocks
        : [
            ...prev.warehouseStocks,
            ...prev.warehouses.map((w) => ({
              id: `ws-${w.id}-${id}`,
              warehouseId: w.id,
              warehouseName: w.name,
              productTypeId: pt.id,
              productTypeName: pt.name,
              productId: id,
              productName: product.name,
              uom: product.uom,
              quantity: 0,
              updatedAt: new Date().toISOString(),
            })),
          ];
      return { ...prev, products: nextProducts, warehouseStocks: nextStocks };
    });
    notify('Product saved and synced to all warehouses.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit Product' : 'Create Product'}</h1>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">Save</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Cancel</button>
          </div>
        </div>
        <div className="max-w-lg rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Product Type *</span>
            <select value={editing.typeId} onChange={(e) => setEditing({ ...editing, typeId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              {data.productTypes.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Name *</span>
            <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. 8 mm - 9 x 12 Inch" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-700 space-y-1">
              <span>Unit (UOM) *</span>
              <select value={editing.uom} onChange={(e) => setEditing({ ...editing, uom: e.target.value as ProductUom })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                <option value="MT">MT</option>
                <option value="Bundle">Bundle</option>
                <option value="KG">KG</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700 space-y-1">
              <span>Est. KG per Unit</span>
              <input type="number" step="0.1" value={editing.estKgPerUnit} onChange={(e) => setEditing({ ...editing, estKgPerUnit: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Description</span>
            <textarea rows={2} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Product"
        subtitle="Complete catalog of TMT Rebar diameters and Tiscon Superlinks stirrup sizes"
        onCreateNew={() => setEditing({ typeId: data.productTypes[0]?.id || '', name: '', uom: 'MT', estKgPerUnit: 1000, description: '' })}
        onExportCsv={() => triggerCsvDownload('products.csv', ['#', 'Product', 'Product Type', 'UOM', 'Est KG/Unit', 'Description'], rows.map((p, i) => [i + 1, p.name, p.typeName, p.uom, p.estKgPerUnit, p.description]))}
      />
      <div className="no-print flex flex-wrap gap-3">
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
          <option value="All">All Product Types</option>
          {data.productTypes.map((p) => (
            <option key={p.id} value={p.name}>{p.name}</option>
          ))}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search product..." className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-w-[200px]" />
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Product</th>
              <th className="py-2.5 px-3 text-left font-medium">Product Type</th>
              <th className="py-2.5 px-3 text-left font-medium">UOM</th>
              <th className="py-2.5 px-3 text-right font-medium">Est. KG/Unit</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p, i) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(p)} className="font-medium text-blue-700 hover:underline">{p.name}</button>
                </td>
                <td className="py-2.5 px-3 text-slate-700 text-xs">{p.typeName}</td>
                <td className="py-2.5 px-3 text-slate-600 text-xs">{p.uom}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600">{p.estKgPerUnit}</td>
                <td className="py-2.5 px-3 text-slate-500 text-xs">{p.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function WarehouseStockView({ warehouseId }: { warehouseId: string }) {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [typeFilter, setTypeFilter] = useState<'All' | 'TATA TISCON' | 'TISCON SUPERLINKS'>('All');
  const [editing, setEditing] = useState<WarehouseStock | null>(null);
  const [qtyInput, setQtyInput] = useState('');

  const warehouse = data.warehouses.find((w) => w.id === warehouseId) || data.warehouses[0];

  const stocks = useMemo(
    () =>
      data.warehouseStocks.filter(
        (s) => s.warehouseId === warehouse.id && (typeFilter === 'All' || s.productTypeName === typeFilter)
      ),
    [data.warehouseStocks, warehouse.id, typeFilter]
  );

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const val = roundNum(Number(qtyInput), 3);
    if (!Number.isFinite(val) || val < 0) return notify('Enter a non-negative stock quantity.', 'error');
    updateState((prev) => ({
      ...prev,
      warehouseStocks: prev.warehouseStocks.map((s) =>
        s.id === editing.id ? { ...s, quantity: val, updatedAt: new Date().toISOString() } : s
      ),
    }));
    notify(`Updated ${warehouse.name} stock for ${editing.productName}.`);
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={handleUpdate} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">Stock ({warehouse.name})</h1>
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg brand-bg px-4 py-1.5 text-xs font-medium text-white">Update</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Cancel</button>
          </div>
        </div>
        <div className="max-w-md rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>Product Name</span>
            <input readOnly value={`${editing.productTypeName} — ${editing.productName}`} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700" />
          </label>
          <label className="block text-xs font-medium text-slate-700 space-y-1">
            <span>{editing.uom === 'MT' ? 'TMT Weight [MT] *' : `Stock Quantity [${editing.uom}] *`}</span>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        title={`Stock (${warehouse.name})`}
        subtitle={`${warehouse.location} — Includes both TATA TISCON (MT) and TISCON SUPERLINKS (Bundles)`}
        onExportCsv={() =>
          triggerCsvDownload(
            `stock-${warehouse.id}.csv`,
            ['#', 'Product Type', 'Product', 'Quantity', 'UOM', 'Est Weight (MT)'],
            stocks.map((s, i) => {
              const p = data.products.find((pr) => pr.id === s.productId);
              const mt = s.uom === 'MT' ? s.quantity : superlinksBundlesToMt(s.quantity, p?.estKgPerUnit || 0);
              return [i + 1, s.productTypeName, s.productName, s.quantity, s.uom, mt];
            })
          )
        }
      />

      <div className="no-print inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
        {(['All', 'TATA TISCON', 'TISCON SUPERLINKS'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              typeFilter === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t === 'All' ? 'All Products' : t}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Product Type</th>
              <th className="py-2.5 px-3 text-left font-medium">Product</th>
              <th className="py-2.5 px-3 text-right font-medium">Quantity</th>
              <th className="py-2.5 px-3 text-left font-medium">UOM</th>
              <th className="py-2.5 px-3 text-right font-medium">Est. Weight [MT]</th>
              <th className="py-2.5 px-3 text-right font-medium w-16">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stocks.map((s, i) => {
              const prod = data.products.find((pr) => pr.id === s.productId);
              const estMt = s.uom === 'MT' ? s.quantity : superlinksBundlesToMt(s.quantity, prod?.estKgPerUnit || 0);
              return (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                  <td className="py-2.5 px-3 text-xs text-slate-700">{s.productTypeName}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{s.productName}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                    {s.quantity.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600">{s.uom}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                    {roundNum(estMt, 2).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      aria-label={`Edit stock for ${s.productName}`}
                      onClick={() => {
                        setEditing(s);
                        setQtyInput(String(s.quantity));
                      }}
                      className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function OrdersPipelineView({ stage }: { stage: 'order' | 'confirmed' | 'loading' | 'loaded' }) {
  const { data, updateState, currentRole, currentWarehouseId } = useAppData();
  const { notify } = useToast();
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [warehouseId, setWarehouseId] = useState(currentWarehouseId || data.warehouses[0]?.id || 'south');
  const [remarks, setRemarks] = useState('');
  const [truckNumber, setTruckNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverNumber, setDriverNumber] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [loadingPosition, setLoadingPosition] = useState(data.loadingPositions[0] || 'Position 1');
  const [loadQtys, setLoadQtys] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');

  const availableWarehouses = useMemo(
    () =>
      currentRole === 'warehouse' && currentWarehouseId
        ? data.warehouses.filter((w) => w.id === currentWarehouseId)
        : data.warehouses,
    [data.warehouses, currentRole, currentWarehouseId]
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.orders.filter((o) => {
      if (currentRole === 'warehouse' && currentWarehouseId && o.warehouseId !== currentWarehouseId) {
        return false;
      }
      const matchesStage =
        stage === 'order'
          ? o.status === 'ORDERED'
          : stage === 'confirmed'
            ? o.status === 'CONFIRMED' || o.status === 'PARTIAL LOADING' || o.status === 'PARTIAL LOADED'
            : stage === 'loading'
              ? o.dispatches.some((d) => d.status === 'LOADING')
              : o.status === 'LOADED' || o.status === 'PARTIAL LOADED' || o.dispatches.some((d) => d.status === 'LOADED');
      if (!matchesStage) return false;
      if (!q) return true;
      return (
        o.partnerName.toLowerCase().includes(q) ||
        o.placedByName.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        (o.warehouseName || '').toLowerCase().includes(q)
      );
    });
  }, [data.orders, stage, search, currentRole, currentWarehouseId]);

  const titleMap = {
    order: 'Order',
    confirmed: 'Confirmed Order',
    loading: 'Loading Order',
    loaded: 'Loaded Order',
  };

  const openDetail = (order: OrderRecord) => {
    setSelectedOrder(order);
    setWarehouseId(order.warehouseId || currentWarehouseId || data.warehouses[0]?.id || 'south');
    setRemarks(stage === 'confirmed' ? '' : order.remarks || '');
    const openDispatch = order.dispatches.find((d) => d.status === 'LOADING') || order.dispatches[order.dispatches.length - 1];
    setTruckNumber(stage === 'confirmed' ? '' : openDispatch?.truckNumber || '');
    setDriverName(stage === 'confirmed' ? '' : openDispatch?.driverName || '');
    setDriverNumber(stage === 'confirmed' ? '' : openDispatch?.driverNumber || '');
    setBillNumber(openDispatch?.billNumber || '');
    setLoadingPosition(openDispatch?.loadingPosition || data.loadingPositions[0] || 'Position 1');
    const initial: Record<string, number> = {};
    order.items.forEach((i) => {
      initial[i.productId] = 0;
    });
    setLoadQtys(initial);
  };

  const handleConfirm = () => {
    if (!selectedOrder) return;
    const wh = data.warehouses.find((w) => w.id === warehouseId);
    try {
      const next = confirmOrderTransition(selectedOrder, warehouseId, wh?.name || 'Warehouse', remarks);
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === next.id ? next : o)),
      }));
      notify(`Order confirmed for ${wh?.name}.`);
      setSelectedOrder(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to confirm order.', 'error');
    }
  };

  const handleReject = () => {
    if (!selectedOrder) return;
    try {
      const next = rejectOrderTransition(selectedOrder, remarks);
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === next.id ? next : o)),
      }));
      notify('Order rejected.', 'info');
      setSelectedOrder(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reject order.', 'error');
    }
  };

  const handleStartLoading = () => {
    if (!selectedOrder) return;
    try {
      const result = applyLoadingTransition(selectedOrder, data.warehouseStocks, loadQtys, {
        truckNumber,
        driverName,
        driverNumber,
        loadingPosition,
        remarks,
      });
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === result.updatedOrder.id ? result.updatedOrder : o)),
        warehouseStocks: result.updatedStocks,
      }));
      notify(
        result.autoClosedAt99
          ? `Order reached 99%+ completion and auto-closed remaining balance. Stock updated.`
          : `Moved to ${result.updatedOrder.status} — warehouse stock updated.`
      );
      setSelectedOrder(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to start loading.', 'error');
    }
  };

  const handleSaveDriverEdit = () => {
    if (!selectedOrder) return;
    const openDispatch = selectedOrder.dispatches.find((d) => d.status === 'LOADING');
    if (!openDispatch) return;
    try {
      const next = updateDispatchDetails(selectedOrder, openDispatch.id, {
        truckNumber,
        driverName,
        driverNumber,
        loadingPosition,
        remarks,
      });
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === next.id ? next : o)),
      }));
      notify('Loading dispatch details updated.');
      setSelectedOrder(next);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update dispatch details.', 'error');
    }
  };

  const handleCancelOrder = () => {
    if (!selectedOrder) return;
    updateState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === selectedOrder.id ? { ...o, status: 'CANCELLED', remarks: remarks || 'Cancelled by admin', isUpdated: true } : o
      ),
    }));
    notify('Order cancelled.', 'info');
    setSelectedOrder(null);
  };

  const handleCompleteLoaded = () => {
    if (!selectedOrder) return;
    const openDispatch = selectedOrder.dispatches.find((d) => d.status === 'LOADING');
    if (!openDispatch) return;
    try {
      const next = completeLoadedTransition(
        selectedOrder,
        openDispatch.id,
        billNumber,
        remarks,
        {
          driverName: driverName.trim() || openDispatch.driverName,
          driverNumber: driverNumber.trim() || openDispatch.driverNumber,
        }
      );
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === next.id ? next : o)),
      }));
      notify(
        next.autoClosedAt99
          ? `Order completed & auto-closed at 99%+ (Bill #${billNumber}).`
          : `Order marked ${next.status} (Bill #${billNumber}).`
      );
      setSelectedOrder(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to mark loaded.', 'error');
    }
  };

  if (selectedOrder) {
    const activeDispatch =
      stage === 'loading'
        ? selectedOrder.dispatches.find((d) => d.status === 'LOADING')
        : selectedOrder.dispatches[selectedOrder.dispatches.length - 1];
    const pct = selectedOrder.completionPct ?? computeOrderCompletionPct(selectedOrder.items);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">{titleMap[stage]} Details</h1>
            <p className="text-xs text-slate-500 font-mono">
              {selectedOrder.id} · {formatIndianDate(selectedOrder.orderDate)} · {selectedOrder.status}
              {selectedOrder.warehouseName ? ` · ${selectedOrder.warehouseName}` : ''}
              {pct > 0 ? ` · ${pct}% loaded` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stage === 'order' && (
              <>
                <button type="button" onClick={handleConfirm} className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800">
                  Confirm
                </button>
                <button type="button" onClick={handleReject} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">
                  Reject
                </button>
              </>
            )}
            {stage === 'confirmed' && (
              <>
                <button type="button" onClick={handleStartLoading} className="rounded-lg brand-bg px-3.5 py-1.5 text-xs font-medium text-white">
                  Loading
                </button>
                <button type="button" onClick={handleCancelOrder} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">
                  Cancel Order
                </button>
              </>
            )}
            {stage === 'loading' && (
              <>
                <button type="button" onClick={handleSaveDriverEdit} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
                  Save Dispatch Info
                </button>
                <button type="button" onClick={handleCompleteLoaded} className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800">
                  Mark Loaded
                </button>
              </>
            )}
            <button type="button" onClick={() => setSelectedOrder(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700">
              Back
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900">{selectedOrder.partnerName}</p>
              <span className="text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded px-2 py-0.5">
                {selectedOrder.warehouseName || 'Warehouse unassigned'}
              </span>
            </div>
            {selectedOrder.autoClosedAt99 && (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 font-medium">
                Order completed — remaining &lt;1% balance auto-closed at 99%+ threshold.
              </div>
            )}
            <div className="overflow-x-auto bg-white rounded border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 text-left font-medium">#</th>
                    <th className="py-2 px-3 text-left font-medium">Type</th>
                    <th className="py-2 px-3 text-left font-medium">Product</th>
                    <th className="py-2 px-3 text-left font-medium">UOM</th>
                    <th className="py-2 px-3 text-right font-medium">Ordered Qty</th>
                    {stage === 'confirmed' && (
                      <>
                        <th className="py-2 px-3 text-right font-medium">Pending Qty</th>
                        <th className="py-2 px-3 text-right font-medium w-28">Loading Qty</th>
                      </>
                    )}
                    {(stage === 'loading' || stage === 'loaded') && (
                      <th className="py-2 px-3 text-right font-medium">Dispatch Qty</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedOrder.items.map((item, i) => {
                    const dispItem = activeDispatch?.items.find((d) => d.productId === item.productId);
                    return (
                      <tr key={item.productId}>
                        <td className="py-2 px-3 font-mono text-slate-500">{i + 1}.</td>
                        <td className="py-2 px-3 text-slate-700">{item.typeName}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{item.productName}</td>
                        <td className="py-2 px-3 text-slate-600">{item.uom}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{item.orderedQty}</td>
                        {stage === 'confirmed' && (
                          <>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700 font-medium">
                              {item.pendingQty}
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max={item.pendingQty}
                                value={loadQtys[item.productId] ?? 0}
                                onChange={(e) =>
                                  setLoadQtys({ ...loadQtys, [item.productId]: Number(e.target.value) })
                                }
                                className="w-24 rounded border border-slate-300 px-2 py-1 text-right font-mono tabular-nums text-xs"
                              />
                            </td>
                          </>
                        )}
                        {(stage === 'loading' || stage === 'loaded') && (
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                            {dispItem?.qty ?? item.loadedQty}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            {stage === 'order' && (
              <label className="block text-xs font-medium text-slate-700 space-y-1">
                <span>Assign Warehouse *</span>
                <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  {availableWarehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </label>
            )}

            {(stage === 'confirmed' || stage === 'loading' || stage === 'loaded') && (
              <>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Truck Number *</span>
                  <input
                    readOnly={stage === 'loaded'}
                    required
                    value={truckNumber}
                    onChange={(e) => setTruckNumber(e.target.value)}
                    placeholder="e.g. WB 19F - 7644"
                    className={`w-full rounded-lg border px-3 py-2 text-sm font-mono ${stage === 'loaded' ? 'bg-slate-50 border-slate-200' : 'border-slate-300'}`}
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs font-medium text-slate-700 space-y-1">
                    <span>Driver Name *</span>
                    <input
                      readOnly={stage === 'loaded'}
                      required
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder="Full name"
                      className={`w-full rounded-lg border px-3 py-2 text-sm ${stage === 'loaded' ? 'bg-slate-50 border-slate-200' : 'border-slate-300'}`}
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 space-y-1">
                    <span>Driver Number (10 digits) *</span>
                    <input
                      readOnly={stage === 'loaded'}
                      required
                      maxLength={10}
                      value={driverNumber}
                      onChange={(e) => setDriverNumber(e.target.value.replace(/\D/g, ''))}
                      placeholder="e.g. 9830001122"
                      className={`w-full rounded-lg border px-3 py-2 text-sm font-mono ${stage === 'loaded' ? 'bg-slate-50 border-slate-200' : 'border-slate-300'}`}
                    />
                  </label>
                </div>

                {(stage === 'loading' || stage === 'loaded') && (
                  <label className="block text-xs font-medium text-slate-700 space-y-1">
                    <span>Bill Number *</span>
                    <input
                      readOnly={stage === 'loaded'}
                      value={billNumber}
                      onChange={(e) => setBillNumber(e.target.value)}
                      placeholder="Invoice / Bill No."
                      className={`w-full rounded-lg border px-3 py-2 text-sm font-mono ${stage === 'loaded' ? 'bg-slate-50 border-slate-200' : 'border-slate-300'}`}
                    />
                  </label>
                )}

                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Loading Position *</span>
                  <select
                    disabled={stage === 'loaded'}
                    value={loadingPosition}
                    onChange={(e) => setLoadingPosition(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-50"
                  >
                    {data.loadingPositions.map((lp) => (
                      <option key={lp} value={lp}>{lp}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <label className="block text-xs font-medium text-slate-700 space-y-1">
              <span>Remarks (Optional)</span>
              <textarea
                readOnly={stage === 'loaded'}
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional dispatch or confirmation notes..."
                className={`w-full rounded-lg border px-3 py-2 text-sm ${stage === 'loaded' ? 'bg-slate-50 border-slate-200' : 'border-slate-300'}`}
              />
            </label>
          </div>
        </div>
      </div>
    );
  }

  const showWarehouseCol = stage === 'confirmed' || stage === 'loading' || stage === 'loaded';
  const showDriverCol = stage === 'loading' || stage === 'loaded';

  return (
    <div className="space-y-4">
      <DataToolbar
        title={titleMap[stage]}
        subtitle="Click any order row to inspect line items, assign warehouse, enter driver details, dispatch partial loads, or finalize billing"
        onExportCsv={() =>
          triggerCsvDownload(
            `${stage}-orders.csv`,
            ['#', 'Order ID', 'Date', 'Channel Partner', 'Warehouse', 'Placed By', 'Driver Name', 'Driver Phone', 'TMT (MT)', 'Superlinks (Bundles)', 'Completion %', 'Status'],
            filteredOrders.map((o, i) => {
              const disp = o.dispatches[o.dispatches.length - 1];
              return [
                i + 1,
                o.id,
                formatIndianDate(o.orderDate),
                o.partnerName,
                o.warehouseName || 'Unassigned',
                o.placedByName,
                disp?.driverName || '',
                disp?.driverNumber || '',
                o.tmtWeightMt,
                o.superlinksBundles,
                `${o.completionPct ?? computeOrderCompletionPct(o.items)}%`,
                o.status,
              ];
            })
          )
        }
      />

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search channel partner, warehouse, employee, or order ID..."
        className="no-print w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
      />

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Order Date</th>
              <th className="py-2.5 px-3 text-left font-medium">Channel Partner</th>
              {showWarehouseCol && <th className="py-2.5 px-3 text-left font-medium">Warehouse</th>}
              {showDriverCol && <th className="py-2.5 px-3 text-left font-medium">Driver</th>}
              <th className="py-2.5 px-3 text-center font-medium">Fresh</th>
              <th className="py-2.5 px-3 text-center font-medium">Updated</th>
              <th className="py-2.5 px-3 text-left font-medium">Placed By</th>
              <th className="py-2.5 px-3 text-right font-medium">TMT [MT]</th>
              <th className="py-2.5 px-3 text-right font-medium">Superlinks</th>
              <th className="py-2.5 px-3 text-left font-medium">Status</th>
              <th className="py-2.5 px-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={10 + (showWarehouseCol ? 1 : 0) + (showDriverCol ? 1 : 0)} className="py-8 text-center text-sm text-slate-500">
                  No orders currently in the <strong>{titleMap[stage]}</strong> stage.
                </td>
              </tr>
            ) : (
              filteredOrders.map((o, i) => {
                const disp = o.dispatches[o.dispatches.length - 1];
                return (
                  <tr key={o.id} onClick={() => openDetail(o)} className="hover:bg-slate-50 cursor-pointer">
                    <td className="py-2.5 px-3 font-mono text-slate-500">{i + 1}.</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">{formatIndianDate(o.orderDate)}</td>
                    <td className="py-2.5 px-3 font-medium text-blue-700 hover:underline">
                      <div>{o.partnerName}</div>
                      <div className="text-[10px] font-mono text-slate-400">{o.id}</div>
                    </td>
                    {showWarehouseCol && (
                      <td className="py-2.5 px-3 text-slate-800 font-medium whitespace-nowrap">
                        {o.warehouseName || <span className="text-slate-400">Unassigned</span>}
                      </td>
                    )}
                    {showDriverCol && (
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {disp?.driverName ? (
                          <div>
                            <div className="font-medium">{disp.driverName}</div>
                            <div className="text-[10px] font-mono text-slate-500">{disp.driverNumber}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-center">
                      {o.isFresh ? <CheckCircle2 className="h-4 w-4 text-emerald-600 mx-auto" /> : <XCircle className="h-4 w-4 text-slate-300 mx-auto" />}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {o.isUpdated ? <CheckCircle2 className="h-4 w-4 text-emerald-600 mx-auto" /> : <XCircle className="h-4 w-4 text-red-400 mx-auto" />}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{o.placedByName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{o.tmtWeightMt}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{o.superlinksBundles}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                      <div>{o.status}</div>
                      {o.autoClosedAt99 && (
                        <div className="text-[10px] font-medium text-emerald-700">Completed (99%+ Auto)</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <Check className="h-4 w-4 text-slate-500 ml-auto" />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function orderStatusClass(status: string): string {
  switch (status) {
    case 'LOADED':
      return 'text-emerald-700';
    case 'CONFIRMED':
      return 'text-blue-700';
    case 'PARTIAL LOADING':
    case 'PARTIAL LOADED':
    case 'LOADING':
      return 'text-amber-700';
    case 'REJECTED':
    case 'CANCELLED':
      return 'text-red-700';
    default:
      return 'text-slate-700';
  }
}

export function PartialOrdersView() {
  const { data, todayIst, updateState, currentRole, currentWarehouseId } = useAppData();
  const { notify } = useToast();
  const [preset, setPreset] = useState<DateFilterPreset>('all');
  const [dayVal, setDayVal] = useState(todayIst);
  const [monthVal, setMonthVal] = useState(todayIst.slice(0, 7));
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState(todayIst);
  const [showCompleted, setShowCompleted] = useState(true);
  const [carryTargetMap, setCarryTargetMap] = useState<Record<string, string>>({});

  const rows = useMemo(() => {
    return data.orders.filter((o) => {
      if (currentRole === 'warehouse' && currentWarehouseId && o.warehouseId !== currentWarehouseId) {
        return false;
      }
      const isPartial =
        o.status === 'PARTIAL LOADING' ||
        o.status === 'PARTIAL LOADED' ||
        o.items.some((i) => i.loadedQty > 0 && i.pendingQty > 0.0001);
      const wasPartialResolved =
        Boolean(o.autoClosedAt99) ||
        Boolean(o.carriedForwardToOrderId) ||
        (o.dispatches.length > 0 && o.status === 'LOADED');
      if (!isPartial && !(showCompleted && wasPartialResolved)) return false;
      return filterByDatePreset(o.orderDate, preset, {
        day: dayVal,
        month: monthVal,
        fromDate,
        toDate,
      });
    });
  }, [data.orders, preset, dayVal, monthVal, fromDate, toDate, showCompleted, currentRole, currentWarehouseId]);

  const handleCarryForward = (source: OrderRecord) => {
    const eligibleTargets = data.orders.filter(
      (t) =>
        t.id !== source.id &&
        t.partnerId === source.partnerId &&
        (t.status === 'ORDERED' || t.status === 'CONFIRMED' || t.status === 'PARTIAL LOADING' || t.status === 'PARTIAL LOADED') &&
        t.orderDate >= source.orderDate
    );
    const chosenId = carryTargetMap[source.id] || eligibleTargets[0]?.id;

    try {
      if (chosenId) {
        const target = data.orders.find((t) => t.id === chosenId);
        if (!target) return;
        const result = carryForwardPartialOrder(source, target);
        updateState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === source.id
              ? result.updatedSource
              : o.id === target.id
                ? result.updatedTarget
                : o
          ),
        }));
        notify(`Carried forward ${result.carriedItemsCount} pending line(s) from ${source.id} to ${target.id}.`);
      } else {
        // Auto-create a follow-up carry-forward order for the same channel partner
        const newOrderId = `ORD-${Date.now().toString().slice(-5)}`;
        const draftTarget: OrderRecord = {
          id: newOrderId,
          orderDate: todayIst,
          partnerId: source.partnerId,
          partnerName: source.partnerName,
          placedById: source.placedById,
          placedByName: source.placedByName,
          isFresh: false,
          isUpdated: true,
          status: 'ORDERED',
          warehouseId: source.warehouseId,
          warehouseName: source.warehouseName,
          remarks: `Carry-forward follow-up from ${source.id}`,
          tmtWeightMt: 0,
          superlinksBundles: 0,
          items: [],
          dispatches: [],
        };
        const result = carryForwardPartialOrder(source, draftTarget);
        updateState((prev) => ({
          ...prev,
          orders: [
            result.updatedTarget,
            ...prev.orders.map((o) => (o.id === source.id ? result.updatedSource : o)),
          ],
        }));
        notify(`Created follow-up order ${newOrderId} with carried-forward balance from ${source.id}.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to carry forward balance.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Partial Orders"
        subtitle="Track partial dispatches, auto-close orders at 99%+ completion, and carry forward remaining balances to the same partner's next order"
        onExportCsv={() =>
          triggerCsvDownload(
            'partial-orders.csv',
            ['#', 'Order ID', 'Date', 'Channel Partner', 'Warehouse', 'Completion %', 'Status', 'Carry Forward To', 'Notes'],
            rows.map((o, i) => [
              i + 1,
              o.id,
              formatIndianDate(o.orderDate),
              o.partnerName,
              o.warehouseName || 'Unassigned',
              `${o.completionPct ?? computeOrderCompletionPct(o.items)}%`,
              o.status,
              o.carriedForwardToOrderId || '',
              o.remarks,
            ])
          )
        }
      />

      <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>Date Filter</span>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as DateFilterPreset)}
            className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]"
          >
            <option value="all">All Dates</option>
            <option value="day">Day Wise</option>
            <option value="month">Month Wise</option>
            <option value="custom">Custom Range</option>
          </select>
        </label>
        {preset === 'day' && (
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Select Day</span>
            <input type="date" value={dayVal} onChange={(e) => setDayVal(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]" />
          </label>
        )}
        {preset === 'month' && (
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Select Month</span>
            <input type="month" value={monthVal} onChange={(e) => setMonthVal(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]" />
          </label>
        )}
        {preset === 'custom' && (
          <>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>From</span>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]" />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>To</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]" />
            </label>
          </>
        )}
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pb-2 cursor-pointer ml-auto">
          <input
            type="checkbox"
            checked={showCompleted}
            onChange={(e) => setShowCompleted(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 accent-[#1B2464]"
          />
          <span>Show completed &amp; carried-forward</span>
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium">Order</th>
              <th className="py-2.5 px-3 text-left font-medium">Channel Partner</th>
              <th className="py-2.5 px-3 text-left font-medium">Warehouse</th>
              <th className="py-2.5 px-3 text-left font-medium">Pending Items</th>
              <th className="py-2.5 px-3 text-left font-medium w-36">Completion</th>
              <th className="py-2.5 px-3 text-left font-medium">Status</th>
              <th className="py-2.5 px-3 text-right font-medium">Carry Forward</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                  No partial orders match this filter.
                </td>
              </tr>
            ) : (
              rows.map((o) => {
                const pct = o.completionPct ?? computeOrderCompletionPct(o.items);
                const pendingLines = o.items.filter((i) => i.pendingQty > 0.0001);
                const isDone = pendingLines.length === 0 && !o.dispatches.some((d) => d.status === 'LOADING');
                const eligibleTargets = data.orders.filter(
                  (t) =>
                    t.id !== o.id &&
                    t.partnerId === o.partnerId &&
                    (t.status === 'ORDERED' || t.status === 'CONFIRMED' || t.status === 'PARTIAL LOADING' || t.status === 'PARTIAL LOADED') &&
                    t.orderDate >= o.orderDate
                );

                return (
                  <tr key={o.id} className="hover:bg-slate-50 align-top">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">{o.id}</div>
                      <div className="text-[11px] font-mono text-slate-500">{formatIndianDate(o.orderDate)}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{o.partnerName}</div>
                      <div className="text-[11px] text-slate-500">By {o.placedByName}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      {o.warehouseName || 'Unassigned'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {pendingLines.length === 0 ? (
                        <span className="text-emerald-700 font-medium">No pending balance</span>
                      ) : (
                        <ul className="space-y-0.5">
                          {pendingLines.map((ln) => (
                            <li key={ln.productId} className="font-mono">
                              {ln.productName}: <strong className="text-amber-800">{ln.pendingQty} {ln.uom}</strong>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                        <span>{pct}%</span>
                        {pct >= 99 && <span className="text-emerald-700 font-sans font-semibold">Auto-Close</span>}
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full transition-all ${pct >= 99 || isDone ? 'bg-emerald-600' : 'bg-amber-500'}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className={`font-semibold ${orderStatusClass(o.status)}`}>
                        {isDone ? 'Order Completed' : o.status}
                      </div>
                      {o.autoClosedAt99 && (
                        <div className="text-[10px] text-emerald-700 font-medium">Auto-closed at 99%+</div>
                      )}
                      {o.carriedForwardToOrderId && (
                        <div className="text-[10px] text-blue-700 font-mono">
                          Moved → {o.carriedForwardToOrderId}
                        </div>
                      )}
                      {o.carriedForwardFromOrderIds && o.carriedForwardFromOrderIds.length > 0 && (
                        <div className="text-[10px] text-indigo-700 font-mono">
                          From {o.carriedForwardFromOrderIds.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {pendingLines.length > 0 ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          {eligibleTargets.length > 0 && (
                            <select
                              value={carryTargetMap[o.id] || eligibleTargets[0].id}
                              onChange={(e) => setCarryTargetMap({ ...carryTargetMap, [o.id]: e.target.value })}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-mono"
                            >
                              {eligibleTargets.map((t) => (
                                <option key={t.id} value={t.id}>{t.id} ({formatIndianDate(t.orderDate)})</option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCarryForward(o)}
                            className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                          >
                            {eligibleTargets.length > 0 ? 'Carry to Next Order' : 'Create Follow-Up'}
                          </button>
                        </div>
                      ) : (
                        <span className="text-emerald-700 font-semibold">Done</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AllOrdersView() {
  const { data, todayIst, currentRole, currentWarehouseId } = useAppData();
  const [preset, setPreset] = useState<DateFilterPreset>('all');
  const [dayVal, setDayVal] = useState(todayIst);
  const [monthVal, setMonthVal] = useState(todayIst.slice(0, 7));
  const [yearVal, setYearVal] = useState(todayIst.slice(0, 4));
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState(todayIst);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  const availableYears = useMemo(() => {
    const years = new Set<string>([todayIst.slice(0, 4)]);
    data.orders.forEach((o) => {
      if (o.orderDate?.length >= 4) years.add(o.orderDate.slice(0, 4));
    });
    return Array.from(years).sort().reverse();
  }, [data.orders, todayIst]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.orders.filter((o) => {
      if (currentRole === 'warehouse' && currentWarehouseId && o.warehouseId !== currentWarehouseId) {
        return false;
      }
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (!filterByDatePreset(o.orderDate, preset, { day: dayVal, month: monthVal, year: yearVal, fromDate, toDate })) {
        return false;
      }
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.partnerName.toLowerCase().includes(q) ||
        o.placedByName.toLowerCase().includes(q) ||
        (o.warehouseName || '').toLowerCase().includes(q)
      );
    });
  }, [data.orders, statusFilter, preset, dayVal, monthVal, yearVal, fromDate, toDate, query, currentRole, currentWarehouseId]);

  const counts = useMemo(() => {
    const c = { all: filtered.length, pending: 0, confirmed: 0, partial: 0, loaded: 0, rejected: 0 };
    filtered.forEach((o) => {
      if (o.status === 'ORDERED') c.pending += 1;
      else if (o.status === 'CONFIRMED') c.confirmed += 1;
      else if (o.status === 'PARTIAL LOADING' || o.status === 'PARTIAL LOADED' || o.status === 'LOADING') c.partial += 1;
      else if (o.status === 'LOADED') c.loaded += 1;
      else if (o.status === 'REJECTED' || o.status === 'CANCELLED') c.rejected += 1;
    });
    return c;
  }, [filtered]);

  return (
    <div className="space-y-4">
      <DataToolbar
        title="All Orders Log"
        subtitle="Unified ledger of pending, confirmed, partial, loaded, rejected, and cancelled orders with day, month, year, and custom date filters"
        onExportCsv={() =>
          triggerCsvDownload(
            'all-orders-log.csv',
            ['#', 'Order ID', 'Date', 'Channel Partner', 'Warehouse', 'Placed By', 'Driver Name', 'Driver Phone', 'TMT (MT)', 'Superlinks (Bundles)', 'Completion %', 'Status', 'Remarks'],
            filtered.map((o, i) => {
              const disp = o.dispatches[o.dispatches.length - 1];
              return [
                i + 1,
                o.id,
                formatIndianDate(o.orderDate),
                o.partnerName,
                o.warehouseName || 'Unassigned',
                o.placedByName,
                disp?.driverName || '',
                disp?.driverNumber || '',
                o.tmtWeightMt,
                o.superlinksBundles,
                `${o.completionPct ?? computeOrderCompletionPct(o.items)}%`,
                o.status,
                o.remarks,
              ];
            })
          )
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
        {[
          { label: 'Total', val: counts.all, cls: 'text-slate-900' },
          { label: 'Pending', val: counts.pending, cls: 'text-amber-700' },
          { label: 'Confirmed', val: counts.confirmed, cls: 'text-blue-700' },
          { label: 'Partial / Loading', val: counts.partial, cls: 'text-indigo-700' },
          { label: 'Loaded', val: counts.loaded, cls: 'text-emerald-700' },
          { label: 'Rejected / Cancelled', val: counts.rejected, cls: 'text-red-700' },
        ].map((k) => (
          <div key={k.label} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 font-medium">{k.label}</p>
            <p className={`text-xl font-bold font-mono tabular-nums ${k.cls}`}>{k.val}</p>
          </div>
        ))}
      </div>

      <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>Status</span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]">
            <option value="ALL">All Statuses</option>
            <option value="ORDERED">Pending (ORDERED)</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PARTIAL LOADING">Partial Loading</option>
            <option value="LOADING">Loading</option>
            <option value="PARTIAL LOADED">Partial Loaded</option>
            <option value="LOADED">Loaded / Completed</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-700 space-y-1">
          <span>Date Filter</span>
          <select value={preset} onChange={(e) => setPreset(e.target.value as DateFilterPreset)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]">
            <option value="all">All Dates</option>
            <option value="day">Day Wise</option>
            <option value="month">Month Wise</option>
            <option value="year">Year Wise</option>
            <option value="custom">Custom Range</option>
          </select>
        </label>
        {preset === 'day' && (
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Day</span>
            <input type="date" value={dayVal} onChange={(e) => setDayVal(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]" />
          </label>
        )}
        {preset === 'month' && (
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Month</span>
            <input type="month" value={monthVal} onChange={(e) => setMonthVal(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]" />
          </label>
        )}
        {preset === 'year' && (
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Year</span>
            <select value={yearVal} onChange={(e) => setYearVal(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]">
              {availableYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
        )}
        {preset === 'custom' && (
          <>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>From</span>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]" />
            </label>
            <label className="text-xs font-medium text-slate-700 space-y-1">
              <span>To</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono min-h-[38px]" />
            </label>
          </>
        )}
        <label className="text-xs font-medium text-slate-700 space-y-1 flex-1 min-w-[180px]">
          <span>Search</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Order ID, partner, warehouse..." className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm min-h-[38px]" />
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Order ID / Date</th>
              <th className="py-2.5 px-3 text-left font-medium">Channel Partner</th>
              <th className="py-2.5 px-3 text-left font-medium">Warehouse</th>
              <th className="py-2.5 px-3 text-left font-medium">Placed By</th>
              <th className="py-2.5 px-3 text-left font-medium">Driver</th>
              <th className="py-2.5 px-3 text-right font-medium">TMT [MT]</th>
              <th className="py-2.5 px-3 text-right font-medium">Bundles</th>
              <th className="py-2.5 px-3 text-right font-medium">Done %</th>
              <th className="py-2.5 px-3 text-left font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-sm text-slate-500">
                  No orders match the selected status and date filter.
                </td>
              </tr>
            ) : (
              filtered.map((o, i) => {
                const disp = o.dispatches[o.dispatches.length - 1];
                const pct = o.completionPct ?? computeOrderCompletionPct(o.items);
                return (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono text-slate-500">{i + 1}.</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">{o.id}</div>
                      <div className="font-mono text-[11px] text-slate-500">{formatIndianDate(o.orderDate)}</div>
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{o.partnerName}</td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{o.warehouseName || '—'}</td>
                    <td className="py-2.5 px-3 text-slate-600">{o.placedByName}</td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      {disp?.driverName ? (
                        <>
                          <div>{disp.driverName}</div>
                          <div className="font-mono text-[10px] text-slate-500">{disp.driverNumber}</div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{o.tmtWeightMt}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{o.superlinksBundles}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{pct}%</td>
                    <td className="py-2.5 px-3">
                      <span className={`font-semibold ${orderStatusClass(o.status)}`}>{o.status}</span>
                      {o.autoClosedAt99 && (
                        <div className="text-[10px] text-emerald-700">99%+ Auto-Closed</div>
                      )}
                      {o.carriedForwardToOrderId && (
                        <div className="text-[10px] text-blue-700 font-mono">→ {o.carriedForwardToOrderId}</div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function VisitPurposesView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [editing, setEditing] = useState<{ id?: string; name: string; serialNo: number; description: string } | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name.trim()) return;
    updateState((prev) => ({
      ...prev,
      visitPurposes: editing.id
        ? prev.visitPurposes.map((v) => (v.id === editing.id ? { ...v, ...editing } : v))
        : [...prev.visitPurposes, { id: `vp-${Date.now().toString(36)}`, ...editing }],
    }));
    notify('Visit Purpose saved.');
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h1 className="text-xl font-semibold text-slate-900">{editing.id ? 'Edit Visit Purpose' : 'Create Visit Purpose'}</h1>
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
        title="Visit Purpose"
        subtitle="Standardized reasons logged during field dealer and project site visits"
        onCreateNew={() => setEditing({ name: '', serialNo: data.visitPurposes.length + 1, description: '' })}
        onExportCsv={() => triggerCsvDownload('visit-purposes.csv', ['#', 'Visit Purpose', 'Description'], data.visitPurposes.map((v, i) => [i + 1, v.name, v.description]))}
      />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Visit Purpose</th>
              <th className="py-2.5 px-3 text-left font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.visitPurposes.map((v, i) => (
              <tr key={v.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3">
                  <button type="button" onClick={() => setEditing(v)} className="font-medium text-blue-700 hover:underline">{v.name}</button>
                </td>
                <td className="py-2.5 px-3 text-slate-600">{v.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function VisitPlanView() {
  const { data, updateState } = useAppData();
  const { notify } = useToast();
  const [empFilter, setEmpFilter] = useState('All');
  const [creating, setCreating] = useState(false);
  const [planDate, setPlanDate] = useState(todayIsoDate());
  const [employeeId, setEmployeeId] = useState(data.employees[0]?.id || '');
  const [partnerId, setPartnerId] = useState(data.channelPartners[0]?.id || '');
  const [purposeName, setPurposeName] = useState(data.visitPurposes[0]?.name || 'Business Development');

  const rows = data.visitPlans.filter((vp) => empFilter === 'All' || vp.employeeId === empFilter);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = data.employees.find((x) => x.id === employeeId);
    const cp = data.channelPartners.find((x) => x.id === partnerId);
    if (!emp || !cp) return;
    updateState((prev) => ({
      ...prev,
      visitPlans: [
        {
          id: `plan-${Date.now().toString(36)}`,
          planDate,
          employeeId: emp.id,
          employeeName: emp.name,
          positionName: emp.positionName,
          partnerId: cp.id,
          partnerName: cp.name,
          partnerType: cp.typeName,
          purposeName,
          status: 'Planned',
        },
        ...prev.visitPlans,
      ],
    }));
    notify('Visit plan assigned.');
    setCreating(false);
  };

  return (
    <div className="space-y-4">
      <DataToolbar
        title="Visit Plan"
        subtitle="Schedule daily dealer and site visits for field sales officers"
        onCreateNew={() => setCreating((c) => !c)}
        createLabel={creating ? 'Close Form' : 'Assign Plan'}
        onExportCsv={() => triggerCsvDownload('visit-plans.csv', ['#', 'Plan Date', 'Employee', 'Position', 'Partner', 'Type', 'Purpose', 'Status'], rows.map((r, i) => [i + 1, formatIndianDate(r.planDate), r.employeeName, r.positionName, r.partnerName, r.partnerType, r.purposeName, r.status]))}
      />

      {creating && (
        <form onSubmit={handleCreate} className="no-print rounded-lg border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Plan Date</span>
            <input type="date" value={planDate} onChange={(e) => setPlanDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
          </label>
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Employee</span>
            <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.positionName})</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Channel Partner</span>
            <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              {data.channelPartners.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700 space-y-1">
            <span>Visit Purpose</span>
            <select value={purposeName} onChange={(e) => setPurposeName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              {data.visitPurposes.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
            </select>
          </label>
          <button type="submit" className="rounded-lg brand-bg px-4 py-2 text-xs font-medium text-white min-h-[38px]">
            Save Plan
          </button>
        </form>
      )}

      <div className="no-print flex items-center gap-3">
        <select value={empFilter} onChange={(e) => setEmpFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
          <option value="All">All Employees</option>
          {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-medium w-12">#</th>
              <th className="py-2.5 px-3 text-left font-medium">Plan Date</th>
              <th className="py-2.5 px-3 text-left font-medium">Employee Name</th>
              <th className="py-2.5 px-3 text-left font-medium">Position</th>
              <th className="py-2.5 px-3 text-left font-medium">Partner Name</th>
              <th className="py-2.5 px-3 text-left font-medium">Partner Type</th>
              <th className="py-2.5 px-3 text-left font-medium">Purpose</th>
              <th className="py-2.5 px-3 text-left font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{i + 1}.</td>
                <td className="py-2.5 px-3 font-mono text-xs text-slate-700">{formatIndianDate(r.planDate)}</td>
                <td className="py-2.5 px-3 font-medium text-slate-900">{r.employeeName}</td>
                <td className="py-2.5 px-3 text-xs text-slate-600">{r.positionName}</td>
                <td className="py-2.5 px-3 text-slate-800">{r.partnerName}</td>
                <td className="py-2.5 px-3 text-xs text-slate-600">{r.partnerType}</td>
                <td className="py-2.5 px-3 text-xs text-slate-600">{r.purposeName}</td>
                <td className={`py-2.5 px-3 text-xs font-semibold ${r.status === 'Completed' ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {r.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
