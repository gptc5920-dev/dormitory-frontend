import { useState } from "react";

const widths = { small: 260, medium: 360, large: 600 };

// eslint-disable-next-line react-refresh/only-export-components
export function useCameraSize(key) {
  const [size, setSize] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return Object.hasOwn(widths, saved) ? saved : "medium";
    } catch { return "medium"; }
  });
  function changeSize(value) {
    if (!Object.hasOwn(widths, value)) return;
    setSize(value);
    try { localStorage.setItem(key, value); } catch { /* The size remains available for this session. */ }
  }
  return { size, changeSize, style: { "--camera-tile-width": `${widths[size]}px` } };
}

export default function CameraSizeControl({ size, onChange }) {
  return <label className="camera-size-control">Camera size
    <select value={size} onChange={(event) => onChange(event.target.value)}>
      <option value="small">Small</option>
      <option value="medium">Medium</option>
      <option value="large">Large</option>
    </select>
  </label>;
}
