import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jade Physio Inventory", description: "Stock, restock requests and deliveries for the clinic.",
  robots: { index: false, follow: false }, appleWebApp: { capable: true, title: "Jade Physio" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#1b5c3d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster position="top-center" richColors toastOptions={{ style: { fontFamily: "inherit", fontSize: 15 } }} />
      </body>
    </html>
  );
}
