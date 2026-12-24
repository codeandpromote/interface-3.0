'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  getDefaultRouteForRole,
  getRoleLabel,
  ROLE_ACCESS_PROFILES,
} from '@/lib/domain';
import { useAppData } from '@/lib/store';
import { UserRole } from '@/lib/types';
import { BrandLogo } from '../BrandLogo';
import { PWAInstallButton } from '../PWAWidgets';

interface LoginGateProps {
  children: React.ReactNode;
  portalName: string;
  allowedRoles?: UserRole[];
}

export function LoginGate({ children, portalName, allowedRoles }: LoginGateProps) {
  const {
    data,
    user,
    pilotUser,
    activeUserEmail,
    authReady,
    authAuthorized,
    currentRole,
    sessionNotice,
    clearSessionNotice,
    signInGoogle,
    signInEmailPassword,
    claimPilotAdmin,
    sendPasswordReset,
    logOutUser,
  } = useAppData();

  const isSignedIn = Boolean(user || pilotUser);

  const [mode, setMode] = useState<'login' | 'claim' | 'reset'>('login');
  const [pilotClaimed, setPilotClaimed] = useState<boolean>(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Check whether first-run pilot Admin setup is still available
  useEffect(() => {
    if (isSignedIn) return;
    let cancelled = false;
    fetch('/api/pilot-auth/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((status: { claimed?: boolean; defaultAdminEmail?: string } | null) => {
        if (cancelled || !status) return;
        const claimed = Boolean(status.claimed);
        setPilotClaimed(claimed);
        if (!claimed) {
          setMode('claim');
          setEmail((prev) => prev || status.defaultAdminEmail || BOOTSTRAP_ADMIN_EMAIL);
        }
      })
      .catch(() => {
        // Default safely to standard login screen
      });
    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  const roleSamples = useMemo(() => {
    const sampleFor = (role: UserRole): string => {
      if (role === 'admin') return BOOTSTRAP_ADMIN_EMAIL;
      const found = data.employees.find((e) => e.active && e.role === role);
      return found?.email || '';
    };
    return ROLE_ACCESS_PROFILES.map((profile) => ({
      ...profile,
      sampleEmail: sampleFor(profile.role),
    }));
  }, [data.employees]);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await signInGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Enter a valid work email address.');
      return;
    }
    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendPasswordReset(cleanEmail);
        setInfoMsg(`Password reset link sent to ${cleanEmail}. Check your inbox or spam folder.`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not send reset email.');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (mode === 'claim') {
      if (password.length < 8) {
        setErrorMsg('Choose a password with at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      setBusy(true);
      try {
        await claimPilotAdmin(cleanEmail, password, 'Pilot Admin');
        setPilotClaimed(true);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Pilot setup failed.');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!password) {
      setErrorMsg('Enter your password.');
      return;
    }
    setBusy(true);
    try {
      await signInEmailPassword(cleanEmail, password);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6">
        <BrandLogo logoUrl={data.branding.logoUrl} companyName={data.branding.companyName} size="md" />
        <div className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  // Signed in, but email not matched to Admin or any active employee
  if (isSignedIn && !authAuthorized) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="h-1.5 w-full" style={{ backgroundColor: data.branding.accentColor || '#EBA321' }} />
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <ShieldAlert className="h-5 w-5 text-amber-700" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900">Account Not Authorized</h1>
                <p className="text-xs text-slate-500">{data.branding.companyName}</p>
              </div>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              You are signed in as <strong className="font-mono text-xs text-slate-900">{activeUserEmail}</strong>, but this email is not listed in the active employee directory yet.
            </p>
            <p className="text-xs text-slate-500">
              Ask your Admin to add this email under <strong>Master &rarr; Employee</strong> with the appropriate role (Admin, ASO, CSE, or Warehouse).
            </p>
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={logOutUser}
                className="inline-flex items-center gap-1.5 rounded-lg brand-bg px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out &amp; Switch Account
              </button>
              <Link
                href="/qr"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                <QrCode className="h-3.5 w-3.5" />
                Public QR Forms
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Signed in & authorized, but wrong workspace for role
  if (isSignedIn && authAuthorized && allowedRoles && !allowedRoles.includes(currentRole)) {
    const targetRoute = getDefaultRouteForRole(currentRole);
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="h-1.5 w-full" style={{ backgroundColor: data.branding.accentColor || '#EBA321' }} />
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                <Lock className="h-5 w-5 text-slate-700" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900">Restricted Workspace</h1>
                <p className="text-xs text-slate-500">Signed in as {getRoleLabel(currentRole)}</p>
              </div>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              Your account ({activeUserEmail}) is assigned to <strong>{getRoleLabel(currentRole)}</strong> and does not have permission to open <strong>{portalName}</strong>.
            </p>
            <div className="pt-2 flex flex-wrap gap-2">
              <Link
                href={targetRoute}
                className="inline-flex items-center gap-1.5 rounded-lg brand-bg px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
              >
                Open My Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={logOutUser}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated: show full sign-in / first-run pilot claim screen
  if (!isSignedIn) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col overflow-x-hidden">
        {/* Top brand bar */}
        <header className="h-14 border-b border-slate-200 bg-white px-4 md:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo logoUrl={data.branding.logoUrl} companyName={data.branding.companyName} size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate font-display leading-tight">
                {data.branding.appName}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{data.branding.companyName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <Link
              href="/qr"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap min-h-[36px]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Partner QR Forms</span>
              <span className="sm:hidden">QR</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 md:p-8">
          <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Sign-in / First-run Setup Card */}
            <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
              <div className="h-1.5 w-full" style={{ backgroundColor: data.branding.accentColor || '#EBA321' }} />
              <div className="p-6 md:p-8 space-y-5 flex-1">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    {mode === 'claim' ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5 text-amber-700" />
                        <span>One-Time Pilot Admin Setup</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Staff Sign-In Required</span>
                      </>
                    )}
                  </div>
                  <h1 className="text-xl font-bold text-slate-900 font-display">{portalName}</h1>
                  <p className="text-xs text-slate-500">
                    {mode === 'claim'
                      ? 'Set your private Admin password once to lock and launch this free pilot. After setup, this form closes permanently.'
                      : `Sign in with your authorized ${data.branding.companyName} account to continue.`}
                  </p>
                </div>

                {sessionNotice && !errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
                  >
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                      <span>{sessionNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={clearSessionNotice}
                      className="text-[11px] font-semibold underline shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                <form onSubmit={handleEmailSubmit} className="space-y-3.5" noValidate>
                  <label className="block text-xs font-medium text-slate-700 space-y-1">
                    <span>{mode === 'claim' ? 'Admin User ID (Email)' : 'Work Email'}</span>
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="name@akspl.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none min-h-[44px]"
                    />
                  </label>

                  {mode !== 'reset' && (
                    <div className="block text-xs font-medium text-slate-700 space-y-1">
                      <div className="flex items-center justify-between">
                        <label htmlFor="login-password">
                          {mode === 'claim' ? 'Create Admin Password (min 8 chars)' : 'Password'}
                        </label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => {
                              setMode('reset');
                              setErrorMsg('');
                              setInfoMsg('');
                            }}
                            className="text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={mode === 'claim' ? 'new-password' : 'current-password'}
                          placeholder={mode === 'claim' ? 'Minimum 8 characters' : 'Enter your password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none min-h-[44px]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {mode === 'claim' && (
                    <label className="block text-xs font-medium text-slate-700 space-y-1">
                      <span>Confirm Admin Password</span>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none min-h-[44px]"
                      />
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg brand-bg px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 min-h-[46px]"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>
                          {mode === 'reset'
                            ? 'Sending link...'
                            : mode === 'claim'
                              ? 'Activating pilot...'
                              : 'Signing in...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-4 w-4" />
                        <span>
                          {mode === 'reset'
                            ? 'Send Password Reset Link'
                            : mode === 'claim'
                              ? 'Create Admin Login & Enter'
                              : 'Sign In'}
                        </span>
                      </>
                    )}
                  </button>

                  {mode === 'reset' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className="w-full text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
                    >
                      Back to Sign In
                    </button>
                  )}

                  {mode === 'claim' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className="w-full text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
                    >
                      Already have a login? Sign in instead
                    </button>
                  )}

                  {mode === 'login' && !pilotClaimed && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('claim');
                        setEmail((prev) => prev || BOOTSTRAP_ADMIN_EMAIL);
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className="w-full text-xs font-medium text-blue-800 hover:underline py-1"
                    >
                      First time here? Set Pilot Admin password
                    </button>
                  )}
                </form>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="shrink mx-3 text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                    or continue with SSO
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 min-h-[44px]"
                >
                  <Mail className="h-4 w-4 text-slate-600" />
                  <span>Continue with Google</span>
                </button>
              </div>
            </section>

            {/* Role Access Overview */}
            <aside className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 md:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Individual Role Access</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    After setting your Admin login, create individual passwords for ASO, CSE, and Warehouse inside <strong>Config &rarr; Account &amp; Cloud Sync</strong>.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {roleSamples.map((r) => (
                    <div key={r.role} className="p-3 bg-white space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{r.title}</span>
                        <span className="text-[11px] font-medium text-slate-500">{r.defaultLanding}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">{r.capabilities}</p>
                      {r.sampleEmail && (
                        <button
                          type="button"
                          onClick={() => {
                            setEmail(r.sampleEmail);
                            setMode('login');
                            setErrorMsg('');
                            setInfoMsg('');
                          }}
                          className="text-[11px] font-mono text-blue-800 hover:underline break-all text-left"
                        >
                          {r.sampleEmail}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <p className="text-xs font-semibold text-slate-900">Customer QR Service Forms</p>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Dealer standee QR scans open directly without login so homeowners and masons can request site visits instantly.
                </p>
                <Link
                  href="/qr"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:underline pt-0.5"
                >
                  Open Public QR Directory
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </aside>
          </div>
        </main>
      </div>
    );
  }

  return <>{children}</>;
}
