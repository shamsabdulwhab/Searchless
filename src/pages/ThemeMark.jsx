export default function ThemeMark({ mark }) {
  const style = {
    left: mark.x,
    top: mark.y,
    width: mark.w,
    height: mark.h,
    transform: mark.tilt ? `rotate(${mark.tilt})` : undefined,
  };
  const { a, b } = mark.colors;
  if (mark.kind === "circuit") {
    return (
      <svg className="planting-ornament" style={style} viewBox="0 0 120 120" aria-hidden="true">
        <path d="M18 78 H48 V42 H78 V70 H104" fill="none" stroke={a} strokeWidth="2" strokeOpacity="0.45" />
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
  return null;
}
