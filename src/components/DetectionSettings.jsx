import { useEffect, useState } from "react";
import { RefreshCw, ScanLine } from "lucide-react";
import { api } from "../api";
import { useDetectionStatus } from "../context/DetectionStatusContext";
import { ErrorMessage } from "./Feedback";
import Modal from "./Modal";

export default function DetectionSettings() {
  const { status, setStatus } = useDetectionStatus();
  const [initialLoadRequired] = useState(() => !status);
  const [loading, setLoading] = useState(() => !status);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!initialLoadRequired && retry === 0) return undefined;
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api("/monitoring/status/", { signal: controller.signal, timeout: 15000 }).then((data) => {
      if (!active) return;
      setStatus(data);
    }).catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [initialLoadRequired, retry, setStatus]);

  return <>
    <div className="settings-detection-controls">
      <span className={`status ${status?.capabilities?.bottle?.ready ? "verified" : "reviewed"}`}>{status?.capabilities?.bottle?.ready ? "Bottle detection ready" : status ? "Check detection setup" : loading ? "Checking detection" : "Detection status unavailable"}</span>
      <button type="button" className="button subtle small" disabled={!status} onClick={() => setOpen(true)}><ScanLine size={16} />Detection details</button>
      <button type="button" className="button subtle small" disabled={loading} onClick={() => setRetry((value) => value + 1)}><RefreshCw size={16} />{loading ? "Refreshing..." : "Refresh status"}</button>
    </div>
    <ErrorMessage message={error} />
    <p className="settings-help">Review the available detection capabilities and the latest status reported by your cameras.</p>
    {open && status && <Modal title="Detection details" onClose={() => setOpen(false)}>
      <section className="model-banner"><ScanLine size={21} /><div><strong>{status.mode}</strong><span>{status.notice}</span></div></section>
      {status.capabilities && <div className="detector-capabilities">{[["bottle", "Bottle detection"], ["smoke", "Smoke detection"], ["possible_drinking", "Possible drinking gesture"]].map(([key, label]) => <section key={key} aria-label={label}><div><strong>{label}</strong><span className={`status ${status.capabilities[key]?.ready ? "verified" : "reviewed"}`}>{status.capabilities[key]?.ready ? "Ready" : "Unavailable"}</span></div><p>{status.capabilities[key]?.detail}</p></section>)}</div>}
      <p className="muted">Face matching compares camera faces with registered active occupants. An unmatched face raises a possible unauthorized person warning for staff review.</p>
    </Modal>}
  </>;
}
