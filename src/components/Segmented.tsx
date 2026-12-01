/** Small segmented control (radio group semantics). */
export default function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs font-medium">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`rounded-md px-2.5 py-1 transition ${value === o.value ? 'bg-card text-accent-strong shadow-sm' : 'text-ink2 hover:text-ink'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
