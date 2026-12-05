import { createContext, useCallback, useContext, useMemo, useState } from "react";

const ActiveCamerasContext = createContext(null);

export function ActiveCamerasProvider({ children }) {
  const [activeCameras, setActiveCameras] = useState(() => new Set());
  const setCameraActive = useCallback((id, active) => {
    setActiveCameras((previous) => {
      if (previous.has(id) === active) return previous;
      const next = new Set(previous);
      if (active) next.add(id); else next.delete(id);
      return next;
    });
  }, []);
  const value = useMemo(() => ({ activeCameras, setCameraActive }), [activeCameras, setCameraActive]);
  return <ActiveCamerasContext.Provider value={value}>{children}</ActiveCamerasContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useActiveCameras = () => useContext(ActiveCamerasContext);
