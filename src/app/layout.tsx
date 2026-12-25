import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { TabBar } from '@/components/site/nav-link';
import { ToastProvider } from '@/components/ui/toast';
import { site } from '@/config/site';
import './globals.css';

// Ө, ү, ₮-г өөрөө зурдаг, «д, т, и»-г болгар хэлбэрээр зурдаггүй фонт. ₮ нь latin-ext дотор байдаг.
const text = Inter({ subsets: ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext'], axes: ['opsz'], variable: '--font-text', display: 'swap' });

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name}: ${site.tagline}`, template: `%s | ${site.name}` },
  description: site.description,
  applicationName: site.name,
  openGraph: { siteName: site.name, locale: 'mn_MN', type: 'website' },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: '#ffffff', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" className={text.variable}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only z-50 rounded-box bg-ink px-4 py-3 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Үндсэн хэсэг рүү очих</a>
        <ToastProvider>
          <Header />
          <main id="main" className="flex-1">{children}</main>
          <div className="above-tabs mt-16 bg-plate"><Footer /></div>
          <TabBar />
        </ToastProvider>
      </body>
    </html>
  );
}
