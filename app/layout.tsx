import type { Metadata } from "next";
import { Geist, Geist_Mono, Baloo_Da_2, Hind_Siliguri } from "next/font/google";
import "./globals.css";
import ClientLayout from "./ClientLayout";
import AnalyticsScripts from "./components/AnalyticsScripts";
import { Toaster } from "react-hot-toast";
import NextTopLoader from "nextjs-toploader";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const balooDa2 = Baloo_Da_2({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-baloo-da-2",
  display: "swap",
});

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: 'Zyra Demo Store | Shop Online in Bangladesh',
    template: '%s | Zyra Demo Store',
  },
  description: 'Shop the best products online with cash on delivery. Fast shipping across Bangladesh.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  icons: {
    icon: '/logo2.png',
  },
  openGraph: {
    type: 'website',
    locale: 'bn_BD',
    siteName: 'Zyra Demo Store',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="bn" className={`${geistSans.variable} ${geistMono.variable} ${balooDa2.variable} ${hindSiliguri.variable}`} suppressHydrationWarning>
      <body style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }} suppressHydrationWarning>
        <NextTopLoader
          color="#0E8A44"
          initialPosition={0.08}
          crawlSpeed={200}
          height={3}
          crawl={true}
          showSpinner={false}
          easing="ease"
          speed={200}
          shadow="0 0 10px #0E8A44,0 0 5px #0E8A44"
          zIndex={9999}
        />
        <AnalyticsScripts />
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 3000,
            style: {
              background: '#ffffff',
              color: '#1f2937',
              borderRadius: '12px',
              padding: '12px 16px',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
              fontSize: '15px',
              fontWeight: 500,
              maxWidth: '92vw',
            },
          }}
        />
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
