import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'HR Modular Cloud Systems',
  description: 'Modulare selbstgehostete Cloud-Plattform auf Next.js, TypeScript & MongoDB',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" className="dark" suppressHydrationWarning>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
