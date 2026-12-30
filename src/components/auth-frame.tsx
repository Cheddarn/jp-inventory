import { Logo } from "./logo";

export const AuthFrame = ({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) => (
  <main className="grid min-h-dvh grid-rows-[1fr_auto] bg-brand lg:grid-cols-2 lg:grid-rows-1">
    <div className="grid min-h-56 place-items-center p-8"><Logo bare className="w-32 sm:w-40 lg:w-64" /></div>
    <div className="rounded-t-[32px] bg-card px-6 pt-9 pb-[max(2.5rem,env(safe-area-inset-bottom))] lg:grid lg:content-center lg:rounded-none lg:rounded-l-[40px] lg:px-16">
      <div className="mx-auto w-full max-w-sm">
        <h1 className="text-[30px] leading-tight font-bold tracking-tight">{title}</h1>
        <p className="mt-1.5 mb-7 text-muted-foreground">{subtitle}</p>
        {children}
      </div>
    </div>
  </main>
);
