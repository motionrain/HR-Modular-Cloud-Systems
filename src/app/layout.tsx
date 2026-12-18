import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'HR Modular Cloud Systems',
  description: 'Pony-Plan, Eventplaner, Pflege-Doku, Kalender, Dateien & Team-Chat',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon-192.png?v=49', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png?v=49', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg?v=49', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png?v=49', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'HR Cloud',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#1F1F1F' },
    { media: '(prefers-color-scheme: light)', color: '#C8C8C8' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" className="dark" suppressHydrationWarning>
      <body className="min-h-[100dvh] overscroll-y-contain">{children}</body>
    </html>
  );
}
