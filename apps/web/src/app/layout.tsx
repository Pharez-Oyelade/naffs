import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Source_Serif_4 } from 'next/font/google';
import './globals.css';

const sansUi = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans-ui',
});

const serifEditorial = Source_Serif_4({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-serif-editorial',
});

export const metadata: Metadata = {
  title: {
    default: 'NaFFS Digital Platform',
    template: '%s | NaFFS',
  },
  description:
    'National Fellowship of Foursquare Students — find campus fellowships, register for events, explore sermons and gallery media, and read the NaFFS Journal.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sansUi.variable} ${serifEditorial.variable}`}>
      <body className="min-h-screen antialiased">
        <a
          href="#main-content"
          className="visually-hidden fixed left-3 top-3 z-50 rounded-md bg-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-white"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
