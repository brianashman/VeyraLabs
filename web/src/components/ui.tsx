import Without3d from './Without3d'
// Small shadcn-style building blocks: Radix for behaviour, Tailwind for looks.
import * as Dialog from '@radix-ui/react-dialog'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { X } from 'lucide-react'
import { useRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import { difficultyName } from '../lib/api'
import { Chevron, useRemembered } from './disclosure'

export const cn = (...classes: ClassValue[]) => twMerge(clsx(classes))

const button = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[3px] border text-[0.9375rem] font-semibold transition-[color,background-color,border-color,opacity,translate] duration-150 active:translate-y-px disabled:cursor-default disabled:opacity-45 disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary: 'border-accent bg-accent text-on-accent hover:bg-[color-mix(in_srgb,var(--accent)_86%,var(--ink))]',
        secondary: 'border-rule text-ink hover:border-ink hover:bg-sunk',
        ghost: 'border-transparent text-muted underline-offset-4 hover:text-ink hover:underline',
        danger: 'border-bad/60 text-bad hover:bg-bad/10',
      },
      size: { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4', lg: 'h-11 px-5 text-base' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export function Button({ className, variant, size, asChild, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return <Component className={cn(button({ variant, size }), className)} {...props} />
}

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('inline-flex items-center gap-1 rounded-[2px] border border-line px-1.5 text-xs leading-5 font-semibold whitespace-nowrap text-muted', className)} {...props} />
}

export function Meter({ value, className, label }: { value: number; className?: string; label?: string }) {
  return (
    <div className={cn('h-1 bg-line', className)} role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="grow h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

const bands = ['Early', 'Developing', 'Capable', 'Strong']
export const band = (p: number) => bands[Math.min(3, Math.floor(p / 25))]

/** Proficiency on a ruler with the four named bands, so a number reads as a stage of learning. */
export function Mastery({ value, label, names }: { value: number; label: string; names?: boolean }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${value} of 100, ${band(value)}`}>
      <div className="grid grid-cols-4 gap-0.5">
        {bands.map((name, i) => (
          <span key={name} className="h-2 bg-line">
            <span className="grow block h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, (value - i * 25) * 4))}%`, animationDelay: `${i * 50}ms` }} />
          </span>
        ))}
      </div>
      {names && (
        <div className="mt-1 grid grid-cols-4 gap-0.5 text-xs text-muted" aria-hidden>
          {bands.map((name) => <span key={name} className={cn(name === band(value) && value > 0 && 'font-bold text-ink')}>{name}</span>)}
        </div>
      )}
    </div>
  )
}

export function Modal({ open, onClose, title, description, children }:
  { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode }) {
  // What the dialog said stays as it was while it closes, even after the caller has cleared it.
  const last = useRef({ title, description, children })
  if (open) last.current = { title, description, children }
  const shown = last.current
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-40 bg-black/55" />
        <Dialog.Content asChild {...(shown.description ? {} : { 'aria-describedby': undefined })}>
          <div className="dialog-panel fixed inset-0 z-50 grid place-items-center p-4">
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto border border-rule border-t-4 border-t-accent bg-surface p-6">
              <div className="flex items-start justify-between gap-4">
                <Dialog.Title className="font-serif text-xl font-semibold">{shown.title}</Dialog.Title>
                <Dialog.Close aria-label="Close" className="cursor-pointer p-1 text-muted hover:text-ink"><X size={18} /></Dialog.Close>
              </div>
              {shown.description && <Dialog.Description className="mt-1 text-muted">{shown.description}</Dialog.Description>}
              <div className="mt-5">{shown.children}</div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Page({ title, subtitle, actions, children }:
  { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main id="main" className="appear mx-auto w-full max-w-5xl px-5 pt-8 pb-16 sm:px-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b-2 border-ink pb-3">
        <div>
          <h1 className="font-serif text-[1.75rem] leading-tight font-semibold">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
        </div>
        {actions}
      </header>
      <div>{children}</div>
    </main>
  )
}

/**
 * A part of a page: its name sits in the margin and the content reads beside it. With `fold` the content can be
 * closed; `fold.summary` then says what is inside, and `fold.keep` (warnings) stays on screen either way.
 */
export function Section({ id, title, aside, children, className, fold }: {
  id?: string; title: string; aside?: ReactNode; children: ReactNode; className?: string
  fold?: { id: string; defaultOpen?: boolean; summary?: ReactNode; keep?: ReactNode }
}) {
  const shell = cn('border-t border-line first:border-t-0', className)
  const columns = 'grid gap-x-8 gap-y-3 md:grid-cols-[11rem_minmax(0,1fr)]'
  const heading = (
    <div>
      <h2 className="font-serif text-lg leading-snug font-semibold">{title}</h2>
      {aside && <div className="mt-1 text-sm text-muted">{aside}</div>}
    </div>
  )
  if (!fold) {
    return (
      <section id={id} className={cn(shell, columns, 'py-7 first:pt-0')}>
        {heading}
        <div className="min-w-0">{children}</div>
      </section>
    )
  }
  return <Folding id={id} shell={shell} columns={columns} heading={heading} fold={fold}>{children}</Folding>
}

function Folding({ id, shell, columns, heading, fold, children }: {
  id?: string; shell: string; columns: string; heading: ReactNode; children: ReactNode
  fold: { id: string; defaultOpen?: boolean; summary?: ReactNode; keep?: ReactNode }
}) {
  const [open, setOpen] = useRemembered(fold.id, fold.defaultOpen ?? false)
  return (
    <section id={id} className={cn(shell, 'py-5 first:pt-0')}>
      <details className="group/fold" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className={cn(columns, 'cursor-pointer list-none py-1 hover:text-accent [&::-webkit-details-marker]:hidden')}>
          {heading}
          <div className="flex min-w-0 items-start gap-3">
            <span className="min-w-0 flex-1 text-muted group-open/fold:invisible">{fold.summary}</span>
            <span className="text-sm font-semibold text-muted group-open/fold:hidden">Show</span>
            <span className="hidden text-sm font-semibold text-muted group-open/fold:inline">Hide</span>
            <span className="mt-1"><Chevron /></span>
          </div>
        </summary>
        <div className="pt-3 md:pl-[13rem]">{children}</div>
      </details>
      {fold.keep && <div className="mt-3 md:pl-[13rem] empty:hidden">{fold.keep}</div>}
    </section>
  )
}

/** Prose that names commands: an option such as --now is never broken across two lines. */
export function KeepOptions({ text }: { text: string }) {
  // Odd pieces are the options.
  return <>{text.split(/(?<=\s)(--?[A-Za-z][\w-]*)/).map((piece, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{piece}</span> : piece))}</>
}

/** Under a long list that draws only its first entries. */
export function ShowMore({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null
  return (
    <p className="py-3 text-sm text-muted">
      {shown} of {total} shown. <Button variant="ghost" size="sm" onClick={onMore}>Show more</Button>
    </p>
  )
}

export function Alert({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="note appear text-bad [--note:var(--bad)]">{children}</p> : null
}

/** Shown over a 3D place that cannot be drawn. */
export function NoRoom({ what = '3D room' }: { what?: string }) {
  return (
    <p role="alert" data-noroom className="absolute inset-x-5 top-5 border border-warn bg-surface p-4">
      This computer could not start 3D graphics, so the {what} cannot be drawn. Your saved work is safe. Turning on hardware acceleration in your browser and reloading may help. <Without3d />
    </p>
  )
}

export function Loading({ error }: { error?: string }) {
  return <main id="main" className="mx-auto max-w-5xl p-8">{error ? <Alert>{error}</Alert> : <p className="delayed font-serif text-muted italic">Loading…</p>}</main>
}

export function Difficulty({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted" title={`Difficulty ${level} of 4`}>
      <span className="inline-flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4].map((i) => <span key={i} className={cn('h-2 w-2 border border-rule', i <= level && 'border-ink bg-ink')} />)}
      </span>
      {difficultyName(level)}
      <span className="sr-only">, difficulty {level} of 4</span>
    </span>
  )
}
