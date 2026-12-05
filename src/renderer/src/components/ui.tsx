import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function Card({
  children,
  className = ''
}: {
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return <div className={`rounded-xl border border-border bg-surface ${className}`}>{children}</div>
}

export function CardHeader({
  title,
  description,
  action
}: {
  title: string
  description?: string
  action?: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

const badgeTone: Record<Tone, string> = {
  neutral: 'border-border bg-raised text-muted',
  accent: 'border-transparent bg-accent-soft text-accent',
  success: 'border-transparent bg-success/10 text-success',
  warning: 'border-transparent bg-warning/10 text-warning',
  danger: 'border-transparent bg-danger/10 text-danger'
}

export function Badge({
  children,
  tone = 'neutral'
}: {
  children: ReactNode
  tone?: Tone
}): React.JSX.Element {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeTone[tone]}`}
    >
      {children}
    </span>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'accent'
}: {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  tone?: Tone
}): React.JSX.Element {
  const iconTone: Record<Tone, string> = {
    neutral: 'bg-raised text-muted',
    accent: 'bg-accent-soft text-accent',
    success: 'bg-success/10 text-success',
    warning: 'bg-warning/10 text-warning',
    danger: 'bg-danger/10 text-danger'
  }

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
          <p className="mt-2 truncate text-2xl font-semibold tracking-tight">{value}</p>
          {hint ? <p className="mt-1 truncate text-xs text-muted">{hint}</p> : null}
        </div>
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${iconTone[tone]}`}
        >
          <Icon size={19} strokeWidth={1.8} />
        </span>
      </div>
    </Card>
  )
}

type ButtonVariant = 'primary' | 'subtle' | 'ghost'

const buttonVariant: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-[#07131a] hover:opacity-90 disabled:opacity-50 dark:text-[#062126] font-semibold',
  subtle: 'bg-raised text-text hover:bg-accent-soft hover:text-accent disabled:opacity-50',
  ghost: 'bg-transparent text-muted hover:bg-raised hover:text-text disabled:opacity-50'
}

export function Button({
  variant = 'subtle',
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
}): React.JSX.Element {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs transition-colors disabled:cursor-not-allowed ${buttonVariant[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  description?: string
  disabled?: boolean
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-6 py-3.5">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-50 ${
          checked ? 'border-transparent bg-accent' : 'border-border bg-raised'
        }`}
      >
        <span
          className={`absolute top-0.5 size-4.5 rounded-full bg-white shadow-sm transition-all ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled = false
}: {
  value: T
  options: Array<{ value: T; label: string; icon?: LucideIcon }>
  onChange: (next: T) => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <div className="inline-flex rounded-lg border border-border bg-raised p-1">
      {options.map((option) => {
        const Icon = option.icon
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs transition-colors disabled:opacity-50 ${
              active ? 'bg-surface font-semibold text-text shadow-sm' : 'text-muted hover:text-text'
            }`}
          >
            {Icon ? <Icon size={14} strokeWidth={1.9} /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Icon size={26} strokeWidth={1.6} />
      </span>
      <h3 className="mt-4 text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}
