import type { Metadata } from 'next';
import React from 'react';
import '../src/index.css';

export const metadata: Metadata = {
  title: 'CRAFT — Make Work Move.',
  description:
    'MAKE WORK MOVE. One workspace for humans and agents — the CRAFT 99 Bellum operating universe (3 Continents, 27 Primary + 72 Expansion Worlds) connected by The Nexus.',
  openGraph: {
    title: 'CRAFT — Make Work Move.',
    description: 'One workspace. Humans and agents. One delivery system.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CRAFT — Make Work Move.',
    description: 'One workspace. Humans and agents. One delivery system.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" type="image/svg+xml" href="/assets/branding/craft-app-icon-master.svg" />
        <link rel="icon" type="image/x-icon" href="/favicon.ico" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=JetBrains+Mono:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#101217] text-[#F1EEE6] antialiased selection:bg-[#FF6A24] selection:text-[#16181D]">
        {children}
      </body>
    </html>
  );
}
