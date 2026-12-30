import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: React.ComponentProps<"section">) => (
  <section className={cn("min-w-0 rounded-3xl bg-card shadow-card print:shadow-none", className)} {...p} />
);
export function CardHeader({ title, action, className }: { title: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-11 items-center justify-between gap-3 px-5 pt-4 pb-1.5", className)}>
      <h2 className="text-[17px] font-bold tracking-tight">{title}</h2>
      {action}
    </div>
  );
}
export const Skeleton = ({ className }: { className?: string }) => <div className={cn("animate-pulse rounded-lg bg-[#e7ede8]", className)} />;
