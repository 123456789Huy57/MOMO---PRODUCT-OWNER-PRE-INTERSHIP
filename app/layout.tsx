import type { Metadata, Viewport } from 'next';
import './fonts.css';
import './globals.css';
import DemoBar from '@/components/DemoBar';
import OfflineBar from '@/components/OfflineBar';

export const metadata: Metadata = {
  title: { default: 'Tiền tiêu hôm nay, prototype học thuật', template: '%s | Tiền tiêu hôm nay' },
  description: 'Prototype của tính năng Tiền Tiêu Hôm Nay cho Quản lý chi tiêu, báo cáo kiến tập UEL.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FDCADE' };

// The two files that draw the first screen. Asked for in the HTML, they arrive before the text is painted.
const FONTS = [
  new URL('../node_modules/@fontsource-variable/momo-trust-sans/files/momo-trust-sans-latin-wght-normal.woff2', import.meta.url),
  new URL('../node_modules/@fontsource/momo-trust-display/files/momo-trust-display-latin-400-normal.woff2', import.meta.url),
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>{FONTS.map((f) => <link key={f.pathname} rel="preload" as="font" type="font/woff2" crossOrigin="anonymous" href={f.pathname} />)}</head>
      <body>
        <div className="relative mx-auto min-h-dvh max-w-[430px] overflow-x-hidden bg-page shadow-light" style={{ backgroundImage: 'linear-gradient(180deg, #FDCADE 0px, #F2F2F6 154px)', backgroundRepeat: 'no-repeat' }}>
          <OfflineBar />
          {children}
        </div>
        <DemoBar />
      </body>
    </html>
  );
}
