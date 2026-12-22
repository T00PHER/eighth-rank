export const Bar = ({ value, label }: { value: number; label: string }) => (
  <span className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
    <i style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
  </span>
)
