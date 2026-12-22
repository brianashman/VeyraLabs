// Small shadcn-style building blocks: Radix for behaviour, Tailwind for looks.
import * as Dialog from '@radix-ui/react-dialog'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { X } from 'lucide-react'
import { motion } from 'motion/react'
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'

export const cn = (...classes: ClassValue[]) => twMerge(clsx(classes))

const button = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        primary: 'bg-linear-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/20 hover:brightness-110',
        secondary: 'border border-line bg-raised text-ink hover:border-accent/60',
        ghost: 'text-muted hover:bg-raised hover:text-ink',
        danger: 'border border-bad/40 text-bad hover:bg-bad/10',
      },
      size: { sm: 'h-8 px-3', md: 'h-10 px-4', lg: 'h-12 px-6 text-base' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export function Button({ className, variant, size, asChild, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return <Component className={cn(button({ variant, size }), className)} {...props} />
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-2xl border border-line bg-surface p-5', className)} {...props} />
}

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full bg-raised px-2.5 py-0.5 text-xs font-medium text-muted', className)} {...props} />
}

export function Meter({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-raised', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        className="h-full rounded-full bg-linear-to-r from-accent to-accent-2"
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
      />
    </div>
  )
}

export function Modal({ open, onClose, title, description, children }:
  { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content asChild {...(description ? {} : { 'aria-describedby': undefined })}>
          <div className="fixed inset-0 z-50 grid place-items-center p-4">
            <motion.div initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
                <Dialog.Close aria-label="Close" className="cursor-pointer text-muted hover:text-ink"><X size={18} /></Dialog.Close>
              </div>
              {description && <Dialog.Description className="mt-1 text-sm text-muted">{description}</Dialog.Description>}
              <div className="mt-4">{children}</div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Page({ title, subtitle, actions, children }:
  { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <motion.main initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto w-full max-w-6xl p-6 lg:p-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
        </div>
        {actions}
      </header>
      {children}
    </motion.main>
  )
}

export function Alert({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">{children}</p> : null
}

export function Loading({ error }: { error?: string }) {
  return <main className="p-10">{error ? <Alert>{error}</Alert> : <p className="animate-pulse text-muted">Loading…</p>}</main>
}

export function Difficulty({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-1" title={`Difficulty ${level} of 4`} aria-label={`Difficulty ${level} of 4`}>
      {[1, 2, 3, 4].map((i) => <span key={i} className={cn('h-3 w-1.5 rounded-full', i <= level ? 'bg-accent' : 'bg-line')} />)}
    </span>
  )
}
