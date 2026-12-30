import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Toaster } from "sonner";
import { LANG_COOKIE, toLang, translate } from "@/lib/i18n";
import "./globals.css";

const pageLang = async () => toLang((await cookies()).get(LANG_COOKIE)?.value);

export const generateMetadata = async (): Promise<Metadata> => ({
  title: translate(await pageLang(), "Jade Physio Inventory"), description: translate(await pageLang(), "Stock, restock requests and deliveries for the clinic."),
  robots: { index: false, follow: false }, appleWebApp: { capable: true, title: "Jade Physio" },
});
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#1b5c3d" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await pageLang()}>
      <body>
        {children}
        <Toaster position="top-center" richColors toastOptions={{ style: { fontFamily: "inherit", fontSize: 15 } }} />
      </body>
    </html>
  );
}
