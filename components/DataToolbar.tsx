'use client';

import React, { useState } from 'react';
import { Download, Filter, Plus, Printer, Upload, X } from 'lucide-react';
import { parseCsv, serializeCsv } from '@/lib/domain';

interface DataToolbarProps {
  title: string;
  subtitle?: string;
  onCreateNew?: () => void;
  createLabel?: string;
  onToggleFilter?: () => void;
  showFilter?: boolean;
  onExportCsv?: () => void;
  csvTemplateHeaders?: string[];
  csvTemplateSample?: string[][];
  onUploadRows?: (rows: Record<string, string>[]) => void;
  uploadPartnerTypes?: string[];
  onUploadPartnerRows?: (rows: Record<string, string>[], partnerType: string) => void;
}

export function triggerCsvDownload(filename: string, headers: string[], rows: unknown[][]) {
  const csv = serializeCsv(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function DataToolbar({
  title,
  subtitle,
  onCreateNew,
  createLabel = 'Create New',
  onToggleFilter,
  showFilter,
  onExportCsv,
  csvTemplateHeaders,
  csvTemplateSample,
  onUploadRows,
  uploadPartnerTypes,
  onUploadPartnerRows,
}: DataToolbarProps) {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedType, setSelectedType] = useState(uploadPartnerTypes?.[0] || '');
  const [parsedRows, setParsedRows] = useState<Record<string, string>[]>([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');

  const canUpload = Boolean((onUploadRows || onUploadPartnerRows) && csvTemplateHeaders);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const { rows } = parseCsv(text);
    if (rows.length === 0) {
      setError('No data rows detected in this CSV file.');
      setParsedRows([]);
      return;
    }
    setParsedRows(rows);
  };

  const handleCommit = () => {
    if (parsedRows.length === 0) {
      setError('Choose a valid CSV file with at least one row.');
      return;
    }
    if (onUploadPartnerRows && selectedType) {
      onUploadPartnerRows(parsedRows, selectedType);
    } else if (onUploadRows) {
      onUploadRows(parsedRows);
    }
    setParsedRows([]);
    setFileName('');
    setUploadOpen(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">{title}</h1>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          {canUpload && (
            <button
              type="button"
              onClick={() => setUploadOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload
            </button>
          )}
          {onCreateNew && (
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 rounded-lg brand-bg px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <Plus className="h-3.5 w-3.5" />
              {createLabel}
            </button>
          )}
          {onToggleFilter && (
            <button
              type="button"
              onClick={onToggleFilter}
              aria-pressed={showFilter}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 min-h-[36px] ${
                showFilter
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              Filter List
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[36px]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {uploadOpen && canUpload && csvTemplateHeaders && (
        <div className="no-print rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-900">Upload {title} CSV File</p>
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              aria-label="Close upload panel"
              className="p-1 text-slate-500 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-slate-700 space-y-1">
              <span className="block font-medium">Choose CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFile}
                className="block w-full max-w-xs text-xs text-slate-700 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-slate-50"
              />
            </label>
            {uploadPartnerTypes && uploadPartnerTypes.length > 0 && (
              <label className="text-xs text-slate-700 space-y-1">
                <span className="block font-medium">Partner Type</span>
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 min-h-[36px]"
                >
                  {uploadPartnerTypes.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              onClick={handleCommit}
              disabled={parsedRows.length === 0}
              className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-40 min-h-[36px]"
            >
              Upload {parsedRows.length > 0 ? `(${parsedRows.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerCsvDownload(
                  `${title.toLowerCase().replace(/\s+/g, '-')}-template.csv`,
                  csvTemplateHeaders,
                  csvTemplateSample || []
                )
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline min-h-[36px]"
            >
              <Download className="h-3.5 w-3.5" />
              Download .csv template
            </button>
          </div>
          {fileName && parsedRows.length > 0 && (
            <p className="text-xs text-emerald-700">
              Ready to import {parsedRows.length} row(s) from <strong>{fileName}</strong>.
            </p>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      )}
    </div>
  );
}
