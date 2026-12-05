import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { api, assetUrl } from "../api";

export default function IncidentEvidence({ incident }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl;
    setImage("");
    setError("");
    setLoading(false);
    if (!incident.snapshot) return undefined;
    // Older backends return public media URLs. New backends protect evidence with token authentication.
    if (!/\/api\/incidents\/[^/]+\/evidence\//.test(incident.snapshot)) {
      setImage(assetUrl(incident.snapshot));
      return undefined;
    }
    setLoading(true);
    api(`/incidents/${incident.id}/evidence/`, { responseType: "blob", timeout: 15000 }).then((blob) => {
      if (!active) return;
      if (!(blob instanceof Blob) || !blob.type.startsWith("image/")) throw new Error("The server did not return an evidence image.");
      objectUrl = URL.createObjectURL(blob);
      setImage(objectUrl);
    }).catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [incident.id, incident.snapshot, retry]);

  return <div className="evidence-frame">
    {image && !error ? <img src={image} alt={`Evidence for ${incident.reference}`} onError={() => setError("The evidence image could not be loaded from server storage.")} />
      : <div className="empty-image"><Eye size={24} /><span>{error || (loading ? "Loading evidence…" : "No snapshot attached")}</span>{error && <button type="button" className="button subtle small" onClick={() => setRetry((value) => value + 1)}>Retry image</button>}</div>}
  </div>;
}
