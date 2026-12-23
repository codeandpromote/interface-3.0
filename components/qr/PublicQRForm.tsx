'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, ChevronDown } from 'lucide-react';
import { useAppData } from '@/lib/store';
import {
  canCreateQrcTicketForPartner,
  todayIsoDate,
  validateIndianPhone,
} from '@/lib/domain';
import { ChannelPartner, QrcTicket } from '@/lib/types';
import { BrandLogo } from '../BrandLogo';

const SERVICE_TYPES = [
  'Roof Casting / Slab Checkup',
  'Column / Foundation Checkup',
  'Site Engineer Visit',
  'Quantity / Steel Estimation',
  'Quality Verification',
  'General Technical Consultation',
];

export function PublicQRForm({ partnerCode }: { partnerCode: string }) {
  const {
    data,
    lookupPublicPartner,
    submitPublicQrcTicket,
    getConfigValue,
  } = useAppData();

  const [partner, setPartner] = useState<ChannelPartner | null>(null);
  const [name, setName] = useState('');
  const [contactNo, setContactNo] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{
    ticketNo: string;
    destination: 'cloud' | 'local';
  } | null>(null);

  const [resolvedCode, setResolvedCode] = useState<string | null>(null);
  const loading = resolvedCode !== partnerCode;

  useEffect(() => {
    let active = true;
    lookupPublicPartner(partnerCode)
      .then((found) => {
        if (active) {
          setPartner(found);
          setResolvedCode(partnerCode);
        }
      })
      .catch(() => {
        if (active) setResolvedCode(partnerCode);
      });
    return () => {
      active = false;
    };
  }, [partnerCode, lookupPublicPartner]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!partner) return;

    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!validateIndianPhone(contactNo)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!serviceType) {
      setError('Please select a service type.');
      return;
    }

    const maxOpen = Number(getConfigValue('MAX_QRSCAN_OPEN', '3'));
    const limitCheck = canCreateQrcTicketForPartner(data.qrcTickets, partner.code, maxOpen);
    if (!limitCheck.allowed) {
      setError(
        `This dealer currently has ${limitCheck.openCount} open service requests (limit: ${limitCheck.limit}). Please try again after our engineer closes an existing request.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const assignedNames = partner.assignedLabels.map((lbl) =>
        lbl.replace(/^.*\((.*)\)$/, '$1').trim()
      );
      const ticketNo = `QRC-${Date.now().toString(36).slice(-5).toUpperCase()}`;
      const newTicket: QrcTicket = {
        id: `qrc-${Date.now().toString(36)}`,
        ticketNo,
        date: todayIsoDate(),
        createdAtIso: new Date().toISOString(),
        daysOpen: 0,
        status: 'OPEN',
        name: name.trim(),
        contactNo: contactNo.trim(),
        serviceType,
        serviceRequired: details.trim(),
        partnerId: partner.id,
        partnerCode: partner.code,
        dealerName: partner.name,
        dealerPhone: partner.phone,
        dealerBlock: partner.block,
        districtName: partner.districtName,
        assignedEmployeeIds: partner.assignedEmployeeIds,
        assignedToNames: assignedNames,
        contactDate: '',
        modeOfService: '',
        notes: '',
      };

      const destination = await submitPublicQrcTicket(newTicket);
      setSubmittedTicket({ ticketNo, destination });
      setName('');
      setContactNo('');
      setServiceType('');
      setDetails('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
      {/* Amber-gold header matching uploaded QR output screenshot */}
      <header
        className="w-full px-5 py-4 flex items-center justify-between gap-3"
        style={{ backgroundColor: data.branding.accentColor || '#EBA321' }}
      >
        <h1
          className="text-lg sm:text-xl font-bold leading-tight font-display"
          style={{ color: data.branding.primaryColor || '#1B2464' }}
        >
          {data.branding.companyName}
        </h1>
        <BrandLogo
          logoUrl={data.branding.logoUrl}
          companyName={data.branding.companyName}
          size="md"
          className="bg-white rounded-sm p-1 shadow-xs border-0"
        />
      </header>

      <main className="flex-1 w-full max-w-md mx-auto p-3.5 sm:p-5">
        {loading ? (
          <div className="rounded-xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
            Loading dealer details...
          </div>
        ) : !partner ? (
          <div className="rounded-xl bg-white border border-slate-200 p-6 text-center space-y-3">
            <AlertCircle className="h-8 w-8 text-amber-600 mx-auto" />
            <h2 className="text-base font-semibold text-slate-900">Dealer Code Not Found</h2>
            <p className="text-xs text-slate-600">
              No active channel partner matched code <span className="font-mono font-semibold">{partnerCode}</span>.
            </p>
            <Link
              href="/qr"
              className="inline-block rounded-lg px-4 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: data.branding.primaryColor || '#1B2464' }}
            >
              Browse Dealers
            </Link>
          </div>
        ) : submittedTicket ? (
          <div className="rounded-xl bg-white border border-slate-200 p-6 text-center space-y-3">
            <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
            <h2 className="text-lg font-semibold text-slate-900">Request Submitted</h2>
            <p className="text-sm text-slate-600">
              Your ticket <strong className="font-mono text-slate-900">{submittedTicket.ticketNo}</strong> has been assigned to {partner.name}&apos;s field engineers.
            </p>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-left text-xs text-slate-600 space-y-1">
              <p className="font-bold text-slate-900 uppercase">Dealer</p>
              <p>{partner.name}</p>
              <p>Contact No. - {partner.phone}</p>
              <p>
                {partner.block ? `${partner.block}, ` : ''}District : {partner.districtName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSubmittedTicket(null)}
              className="w-full rounded-lg py-3 text-sm font-semibold text-white"
              style={{ backgroundColor: data.branding.primaryColor || '#1B2464' }}
            >
              Submit Another Request
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4 shadow-xs"
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="block text-sm font-bold text-slate-900 tracking-tight">NAME</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none min-h-[44px]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-sm font-bold text-slate-900 tracking-tight">CONTACT NO.</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                placeholder="Enter 10-digit number"
                value={contactNo}
                onChange={(e) => setContactNo(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none min-h-[44px]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-sm font-bold text-slate-900 tracking-tight">SERVICE TYPE</span>
              <div className="relative">
                <select
                  required
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="w-full appearance-none rounded-md border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-sm text-slate-900 focus:border-slate-500 focus:outline-none min-h-[44px]"
                >
                  <option value="">Select Service Type</option>
                  {SERVICE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-4 w-4 text-slate-600 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="block text-sm font-bold text-slate-900 tracking-tight">
                DETAILS of SERVICE REQUIRED
              </span>
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none resize-y"
              />
            </label>

            <div className="pt-1 space-y-1.5">
              <p className="text-sm font-bold text-slate-900 tracking-tight">DEALER</p>
              <div className="space-y-1 text-sm text-slate-700 font-medium">
                <p>{partner.name}</p>
                <p>Contact No. - {partner.phone}</p>
                <p>
                  {partner.block ? `${partner.block}, ` : ''}District : {partner.districtName}
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md py-3.5 text-base font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 min-h-[48px]"
              style={{ backgroundColor: data.branding.primaryColor || '#1B2464' }}
            >
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
