'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useAppData } from '@/lib/store';
import { BrandLogo } from '@/components/BrandLogo';

export default function QrDirectoryPage() {
  const { data } = useAppData();

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
      <header
        className="w-full px-5 py-4 flex items-center justify-between gap-3"
        style={{ backgroundColor: data.branding.accentColor || '#EBA321' }}
      >
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="Back to Admin Portal"
            className="rounded-md bg-white/80 p-1.5 text-slate-900 hover:bg-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1
            className="text-lg font-bold leading-tight font-display"
            style={{ color: data.branding.primaryColor || '#1B2464' }}
          >
            {data.branding.companyName} — QR Directory
          </h1>
        </div>
        <BrandLogo logoUrl={data.branding.logoUrl} companyName={data.branding.companyName} size="sm" />
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto p-4 sm:p-6 space-y-4">
        <p className="text-xs text-slate-600">
          Open any dealer link below to preview the exact customer-facing QR Connect service form.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data.channelPartners.map((cp) => (
            <Link
              key={cp.id}
              href={`/qr/${encodeURIComponent(cp.code)}`}
              className="rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-400 transition-colors flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{cp.name}</p>
                <p className="text-xs font-mono text-slate-500 mt-0.5">Code: {cp.code}</p>
                <p className="text-xs text-slate-600 mt-1">
                  {cp.block ? `${cp.block}, ` : ''}{cp.districtName}
                </p>
              </div>
              <ExternalLink className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
