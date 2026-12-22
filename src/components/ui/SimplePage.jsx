export default function SimplePage({ title, subtitle, points=[] }) {
  return (
    <div className="space-y-5">
      <div><h1 className="page-title">{title}</h1><p className="muted mt-1">{subtitle}</p></div>
      <div className="card p-5">
        <h2 className="font-semibold text-neutral-900 mb-3">Planned / Next Phase</h2>
        <ul className="list-disc pl-5 space-y-2 text-sm text-neutral-700">
          {points.map((p,i)=><li key={i}>{p}</li>)}
        </ul>
      </div>
    </div>
  );
}
