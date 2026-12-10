// Placeholder for sections that later phases build.
export function ComingSoon({ title, phase, text }: { title: string; phase: string; text: string }) {
  return (
    <div className="bc-glass soon">
      <span className="lbl">{phase}</span>
      <h1 className="display">{title}</h1>
      <p className="lead" style={{ maxWidth: 560 }}>{text}</p>
    </div>
  );
}
