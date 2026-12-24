import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/lib/store';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ToastProvider } from '@/components/ToastProvider';
import { OfflineIndicator } from '@/components/PWAWidgets';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-plus-jakarta',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-dm-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
});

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
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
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
