import { createContext, useContext, useMemo, useState } from "react";

const DetectionStatusContext = createContext(null);

export function DetectionStatusProvider({ children }) {
  const [status, setStatus] = useState(null);
  const value = useMemo(() => ({ status, setStatus }), [status]);
  return <DetectionStatusContext.Provider value={value}>{children}</DetectionStatusContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDetectionStatus() {
  return useContext(DetectionStatusContext);
}
