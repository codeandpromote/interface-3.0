'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, ExternalLink, Printer, X } from 'lucide-react';
import { ChannelPartner } from '@/lib/types';
import { buildPartnerQrUrl } from '@/lib/domain';
import { useAppData } from '@/lib/store';
import { BrandLogo } from './BrandLogo';
import { useToast } from './ToastProvider';

interface QRPosterModalProps {
  partner: ChannelPartner | null;
  onClose: () => void;
}

export function QRPosterModal({ partner, onClose }: QRPosterModalProps) {
  const { data, getEffectiveBaseUrl } = useAppData();
  const { notify } = useToast();
  const [dataUrl, setDataUrl] = useState('');

  const qrUrl = partner ? buildPartnerQrUrl(getEffectiveBaseUrl(), partner.code) : '';

  useEffect(() => {
    if (!qrUrl) return;
    let active = true;
    QRCode.toDataURL(qrUrl, { width: 320, margin: 2, color: { dark: '#111827', light: '#FFFFFF' } })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [qrUrl]);

  if (!partner) return null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      notify('QR feedback link copied to clipboard.');
    } catch {
      notify('Could not copy link automatically.', 'error');
    }
  };

  const downloadPng = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-${partner.code}.png`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="no-print flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Channel Partner QR Standee</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR dialog"
            className="p-1 rounded-md text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Standee Preview matching uploaded screenshot branding */}
        <div className="p-5 bg-slate-50">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div
              className="flex items-center justify-between px-4 py-3"
              style={{ backgroundColor: data.branding.accentColor }}
            >
              <span className="text-sm font-bold" style={{ color: data.branding.primaryColor }}>
                {data.branding.companyName}
              </span>
              <BrandLogo logoUrl={data.branding.logoUrl} companyName={data.branding.companyName} size="sm" />
            </div>
            <div className="p-5 text-center space-y-2">
              <p className="text-xs font-medium text-slate-500">Scan for Technical Site Check &amp; Support</p>
              <div className="mx-auto w-48 h-48 flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2">
                {dataUrl ? (
                  <img
                    src={dataUrl}
                    alt={`QR code for ${partner.name}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-xs text-slate-400">Generating QR...</div>
                )}
              </div>
              <p className="text-sm font-semibold text-slate-900">{partner.name}</p>
              <p className="text-xs text-slate-600 font-mono tabular-nums">
                {partner.code} · {partner.phone}
              </p>
              <p className="text-xs text-slate-500">
                {partner.block ? `${partner.block}, ` : ''}District: {partner.districtName}
              </p>
            </div>
          </div>

          <p className="no-print mt-3 text-[11px] text-slate-500 break-all font-mono bg-white border border-slate-200 rounded-md px-2.5 py-1.5">
            {qrUrl}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy URL
          </button>
          <a
            href={`/qr/${encodeURIComponent(partner.code)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Form
          </a>
          <button
            type="button"
            onClick={downloadPng}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg brand-bg px-3.5 py-1.5 text-xs font-medium text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Standee
          </button>
        </div>
      </div>
    </div>
  );
}

export function MiniQrCell({ code, onClick }: { code: string; onClick: () => void }) {
  const { getEffectiveBaseUrl } = useAppData();
  const [src, setSrc] = useState('');

  useEffect(() => {
    const url = buildPartnerQrUrl(getEffectiveBaseUrl(), code);
    let active = true;
    QRCode.toDataURL(url, { width: 96, margin: 1 })
      .then((res) => active && setSrc(res))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [code, getEffectiveBaseUrl]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`View QR code for ${code}`}
      className="h-12 w-12 rounded border border-slate-200 bg-white p-0.5 hover:border-slate-400 transition-colors"
    >
      {src ? (
        <img src={src} alt={`QR ${code}`} className="h-full w-full object-contain" />
      ) : (
        <span className="text-[10px] text-slate-400">QR</span>
      )}
    </button>
  );
}
