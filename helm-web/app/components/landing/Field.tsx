export default function Field({ label, onChange, ...input }: {
  label: string; type: string; value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string; minLength?: number;
}) {
  return (
    <label>
      <span>{label}</span>
      <input required {...input} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
