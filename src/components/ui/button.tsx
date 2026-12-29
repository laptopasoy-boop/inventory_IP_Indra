// Adapted from shadcn/ui, New York button. See SHADCN-LICENSE.md.
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "../../lib/utils";
export const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap gap-2 rounded-lg font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-emerald-500",
  {
    variants: {
      variant: {
        primary: "bg-[#007856] text-white hover:bg-[#005e44]",
        outline: "border border-[#dce1e0] bg-white hover:bg-[#f4f7f6]",
        ghost: "hover:bg-[#edf2f0]",
        danger: "bg-red-700 text-white hover:bg-red-800",
      },
      size: {
        normal: "h-10 px-4 text-sm",
        sm: "h-9 px-3 text-[13px]",
        icon: "size-9 p-0",
      },
    },
    defaultVariants: { variant: "outline", size: "normal" },
  },
);

export function Button({
  asChild = false,
  variant = "outline",
  size = "normal",
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
