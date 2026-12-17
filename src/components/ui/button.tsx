import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../../utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D92D32] disabled:pointer-events-none disabled:opacity-45 cursor-pointer shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-[#D92D32] text-white hover:bg-[#9F1D25]',
        secondary: 'bg-[#FFF9F0] text-[#252525] border border-[#EAE0D2] hover:bg-[#F5ECE0]',
        outline: 'bg-white text-[#252525] border border-[#EAE0D2] hover:bg-[#FFF9F0]',
        ghost: 'bg-transparent text-[#252525] hover:bg-[#F5ECE0]',
        danger: 'bg-white text-[#D92D32] border border-[#D92D32]/30 hover:bg-[#D92D32]/8',
        gold: 'bg-[#E7B84B] text-[#252525] hover:bg-[#D9A735]',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-10 px-4 text-sm',
        lg: 'h-11 px-6 text-sm font-semibold',
        icon: 'h-9 w-9 p-0',
        iconSm: 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = 'Button';
