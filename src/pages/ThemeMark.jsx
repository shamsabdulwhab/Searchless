export default function ThemeMark({ mark }) {
  const style = {
    left: mark.x,
    top: mark.y,
    width: mark.w,
    height: mark.h,
    transform: mark.tilt ? `rotate(${mark.tilt})` : undefined,
  };
  const { a, b, c } = mark.colors;
  if (mark.kind === "circuit") {
    return (
      <svg className="planting-ornament" style={style} viewBox="0 0 120 120" aria-hidden="true">
        <path d="M18 78 H48 V42 H78 V70 H104" fill="none" stroke={a} strokeWidth="2" strokeOpacity="0.45" />
        <circle cx="48" cy="42" r="5" fill={b} fillOpacity="0.7" />
        <rect x="74" y="64" width="10" height="10" fill={a} fillOpacity="0.35" />
      </svg>
    );
  }
  if (mark.kind === "script") {
    return (
      <svg className="planting-ornament" style={style} viewBox="0 0 120 120" aria-hidden="true">
        <path d="M22 86 C40 20 78 18 96 48" fill="none" stroke={a} strokeWidth="2.2" strokeOpacity="0.4" />
        <path d="M34 70 C58 58 70 78 96 64" fill="none" stroke={b} strokeWidth="1.6" strokeOpacity="0.55" />
      </svg>
    );
  }
  if (mark.kind === "seal") {
    return (
      <svg className="planting-ornament" style={style} viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="34" fill="none" stroke={a} strokeWidth="1.6" strokeOpacity="0.4" />
        <circle cx="60" cy="60" r="22" fill="none" stroke={b} strokeWidth="1.2" strokeOpacity="0.5" />
        <path d="M40 60 H80" stroke={a} strokeWidth="1.4" strokeOpacity="0.35" />
      </svg>
    );
  }
  if (mark.kind === "gathering") {
    return (
      <svg className="planting-ornament" style={style} viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="46" cy="58" r="22" fill={b} fillOpacity="0.45" />
        <circle cx="74" cy="54" r="18" fill={a} fillOpacity="0.28" />
        <circle cx="62" cy="78" r="16" fill={c} fillOpacity="0.8" />
      </svg>
    );
  }
  return (
    <svg className="planting-ornament" style={style} viewBox="0 0 200 140" aria-hidden="true">
      <ellipse cx="104" cy="74" rx="92" ry="54" fill={b} fillOpacity="0.18" />
      <ellipse cx="78" cy="66" rx="46" ry="30" fill={c} fillOpacity="0.45" />
    </svg>
  );
}
