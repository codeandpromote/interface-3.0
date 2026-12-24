import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppProvider } from '@/lib/store';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ToastProvider } from '@/components/ToastProvider';
import { OfflineIndicator } from '@/components/PWAWidgets';

export const viewport: Viewport = {
  themeColor: '#1B2464',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'iNTERFACE 3.0 — Anil Krishna Steel Pvt. Ltd.',
  description:
    'Installable field force, sales operations, TMT & Superlinks inventory, dispatch, and QR customer service PWA.',
  openGraph: {
    title: 'iNTERFACE 3.0 — Anil Krishna Steel Pvt. Ltd.',
    description:
      'Installable field force, sales operations, TMT & Superlinks inventory, dispatch, and QR customer service PWA.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'iNTERFACE 3.0 — Anil Krishna Steel Pvt. Ltd.',
    description:
      'Installable field force, sales operations, TMT & Superlinks inventory, dispatch, and QR customer service PWA.',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'iNTERFACE',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <ErrorBoundary>
          <ToastProvider>
            <AppProvider>
              {children}
              <OfflineIndicator />
            </AppProvider>
          </ToastProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
