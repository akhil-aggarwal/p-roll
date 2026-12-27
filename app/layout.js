import './globals.css';

// The trial page on claude.ai has no app icon or manifest of its own.
const icons = process.env.NEXT_PUBLIC_TRIAL_PAGE ? {} : {
  manifest: '/manifest.webmanifest', icons: { icon: '/icon-192.png', apple: '/icon-180.png' }, appleWebApp: { capable: true, title: 'P-ROLL', statusBarStyle: 'default' },
};
export const metadata = { title: 'P-ROLL', description: 'Staff attendance, hours and pay', robots: { index: false, follow: false }, ...icons };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#1456c4' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
