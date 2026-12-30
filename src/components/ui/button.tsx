import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors select-none disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-[1.15em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-white hover:bg-primary-hover",
        outline: "border border-input bg-card hover:bg-muted",
        soft: "bg-primary-soft text-primary hover:bg-[#dbe7fb]",
        ghost: "hover:bg-muted",
        destructive: "bg-out text-white hover:bg-[#941d16]",
      },
      size: { default: "h-12 px-5 text-base md:h-11 md:text-[15px]", sm: "h-11 px-3.5 text-[15px] md:h-9 md:text-sm", icon: "size-11" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

interface Props extends React.ComponentProps<"button">, VariantProps<typeof buttonVariants> { asChild?: boolean; busy?: boolean }

export function Button({ className, variant, size, asChild, busy, children, disabled, type = "button", ...props }: Props) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) return <Slot.Root className={classes} {...props}>{children}</Slot.Root>;
  return (
    <button type={type} className={classes} disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
      {busy && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
