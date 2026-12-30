import { Logo } from "./logo";

export const AuthFrame = ({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) => (
  <main className="grid min-h-dvh content-start justify-center bg-card px-5 pt-14 pb-10 sm:content-center sm:bg-background sm:pt-10">
    <div className="w-[min(26rem,calc(100vw-2.5rem))] sm:rounded-2xl sm:border sm:bg-card sm:p-9 sm:shadow-card">
      <Logo className="size-12" />
      <h1 className="mt-5 text-[28px] leading-tight font-bold tracking-tight">{title}</h1>
      <p className="mt-1 mb-7 text-muted-foreground">{subtitle}</p>
      {children}
    </div>
  </main>
);
