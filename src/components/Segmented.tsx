interface Props<T extends string> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  className?: string
  title?: string
}

/** A row of toggle buttons (aria-pressed) acting as one choice. */
export function Segmented<T extends string>({ label, value, options, onChange, className, title }: Props<T>) {
  return (
    <div className={`seg ${className ?? ''}`} role="group" aria-label={label} title={title}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
