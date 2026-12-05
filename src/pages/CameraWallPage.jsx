import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, Settings2, Video, Wifi } from "lucide-react";
import { Link } from "react-router-dom";
import { api, apiList, rows } from "../api";
import { Empty, ErrorMessage, Loading } from "../components/Feedback";
import FilterBar from "../components/FilterBar";
import { cameraFields, cameraMatches } from "../filters";
import { publishCameraPreview } from "../sharedCamera";
import { useActiveCameras } from "../context/ActiveCamerasContext";
import CameraSizeControl, { useCameraSize } from "../components/CameraSizeControl";

const CAMERA_BINDINGS_KEY = "dormitory_camera_device_bindings";

function readCameraBindings() {
  try {
    const saved = JSON.parse(localStorage.getItem(CAMERA_BINDINGS_KEY) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function sourceStatus(source, deviceId, streaming) {
  if (!source.is_enabled) return "Disabled";
  if (streaming) return "Live";
  if (source.source_type === "webcam" && deviceId) return "Ready";
  if (source.source_type === "webcam") return "Waiting for camera";
  if (source.source_type === "ip_camera") return source.has_stream_url ? "Ready" : "Setup needed";
  return "Recorded source";
}

function CameraWallTile({ source, deviceId, hidden }) {
  const { activeCameras } = useActiveCameras();
  const useSharedPreview = source.source_type === "webcam" && (!deviceId || activeCameras.has(source.id));
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const activeRef = useRef(false);
  const startingRef = useRef(false);
  const sessionRef = useRef(0);
  const [streaming, setStreaming] = useState(false);
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const [sharingError, setSharingError] = useState("");
  const isBrowserCamera = source.source_type === "webcam";
  const isIpCamera = source.source_type === "ip_camera";
  const canStream = source.is_enabled && (isBrowserCamera || (isIpCamera && source.has_stream_url));

  const stopStream = useCallback(() => {
    activeRef.current = false;
    startingRef.current = false;
    sessionRef.current += 1;
    clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setImage("");
    setStreaming(false);
  }, []);

  const startStream = useCallback(async () => {
    if (activeRef.current || startingRef.current || !canStream) return;
    setError("");
    activeRef.current = true;
    startingRef.current = true;
    const session = sessionRef.current;
    if (isIpCamera || useSharedPreview) {
      async function refresh() {
        try {
          const data = isIpCamera
            ? await api(`/camera-sources/${source.id}/snapshot/`, { method: "POST", body: JSON.stringify({ detect: false, preview_width: 640 }) })
            : await api(`/camera-sources/${source.id}/shared-frame/`, { timeout: 10000 });
          if (session !== sessionRef.current) return;
          setImage(data.image);
          setError("");
          setStreaming(Boolean(data.image));
          timerRef.current = setTimeout(refresh, isIpCamera ? 3000 : 2000);
        } catch (err) {
          if (session !== sessionRef.current) return;
          setError(`Camera connection failed: ${err.message}`);
          setStreaming(false);
          timerRef.current = setTimeout(refresh, 5000);
        } finally {
          if (session === sessionRef.current) startingRef.current = false;
        }
      }
      await refresh();
      return;
    }
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser does not support camera capture.");
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: deviceId },
          width: { ideal: 640 },
          height: { ideal: 360 },
          frameRate: { ideal: 15, max: 20 },
        },
        audio: false,
      });
      if (session !== sessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) throw new Error("Camera preview is not available.");
      streamRef.current = stream;
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (session !== sessionRef.current) return;
          stopStream();
          setError("Camera disconnected. Reconnecting...");
          timerRef.current = setTimeout(startStream, 5000);
        };
      });
      video.srcObject = stream;
      await video.play();
      if (session !== sessionRef.current) return;
      setStreaming(true);
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      if (session !== sessionRef.current) return;
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      activeRef.current = false;
      setError(`Camera access failed: ${err.message}`);
      if (err.name !== "NotAllowedError" && err.name !== "SecurityError") timerRef.current = setTimeout(startStream, 5000);
    } finally {
      if (session === sessionRef.current) startingRef.current = false;
    }
  }, [canStream, deviceId, isIpCamera, useSharedPreview, source.id, stopStream]);

  useEffect(() => {
    startStream();
    return stopStream;
  }, [startStream, stopStream]);

  useEffect(() => {
    if (!isBrowserCamera || useSharedPreview || !streaming || !videoRef.current) return undefined;
    return publishCameraPreview(videoRef.current, source.id, setSharingError);
  }, [isBrowserCamera, useSharedPreview, streaming, source.id]);

  const status = sourceStatus(source, deviceId, streaming);
  const statusClass = streaming ? "verified" : "reviewed";

  return <article className={`camera-wall-tile${hidden ? " hidden" : ""}`}>
    <header className="camera-wall-tile-heading">
      <div><h2>{source.name}</h2><span>{source.location}{source.room_number ? ` - Room ${source.room_number}` : ""}</span></div>
      <span className={`status ${statusClass}`}>{status}</span>
    </header>
    <div className="camera-wall-frame">
      {isBrowserCamera && !useSharedPreview && <video ref={videoRef} playsInline muted className={streaming ? "" : "hidden"} />}
      {(isIpCamera || useSharedPreview) && streaming && <img src={image} alt={`${source.name} live preview`} />}
      {!streaming && <div className="camera-wall-placeholder">
        {isIpCamera ? <Wifi size={31} /> : <Camera size={31} />}
        <strong>{source.is_enabled ? status : "Source disabled"}</strong>
        <span>{isIpCamera ? source.has_stream_url ? "Connecting automatically..." : "Add an RTSP URL in Monitoring setup." : isBrowserCamera ? deviceId ? "Connecting automatically..." : "Open this camera on its connected device to share its preview." : "This source is available for recorded footage processing."}</span>
      </div>}
      {streaming && <span className="camera-wall-live"><i />Live</span>}
    </div>
    <footer className="camera-wall-tile-footer">
      <span>{source.source_type.replaceAll("_", " ")}</span>
    </footer>
    {error && <p className="camera-wall-error">{error}</p>}
    {sharingError && <p className="camera-wall-error">Unable to share preview: {sharingError}</p>}
  </article>;
}

export default function CameraWallPage() {
  const cameraSize = useCameraSize("dormitory_camera_wall_size");
  const [filters, setFilters] = useState({});
  const [sources, setSources] = useState([]);
  const [bindings, setBindings] = useState(readCameraBindings);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadSources = useCallback(async (showRefreshState = false) => {
    if (showRefreshState) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const data = await apiList("/camera-sources/?page_size=200");
      setSources(rows(data));
      setBindings(readCameraBindings());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSources();
  }, [loadSources]);

  const visibleSources = sources.filter((source) => cameraMatches(source, filters, bindings));
  const enabledSourceCount = visibleSources.filter((source) => source.is_enabled).length;

  return <div className="page">
    <div className="page-actions"><Link className="button subtle" to="/monitoring"><Settings2 size={17} />Manage cameras</Link></div>
    <ErrorMessage message={error} />
    {loading ? <Loading label="Loading camera sources" /> : <>
      <FilterBar label="Camera Wall" value={filters} onChange={setFilters} onReset={() => setFilters({})} searchLabel="Search cameras" count={visibleSources.length} fields={cameraFields(sources, true)} />
      {visibleSources.length < sources.length && <p className="camera-filter-note">Hidden streams keep running.</p>}
      <section className="camera-wall-toolbar panel">
        <h2>{enabledSourceCount} enabled source{enabledSourceCount === 1 ? "" : "s"}</h2>
        <div className="camera-wall-actions"><CameraSizeControl size={cameraSize.size} onChange={cameraSize.changeSize} /><button className="icon-button" type="button" title="Refresh sources" onClick={() => loadSources(true)} disabled={refreshing}><RefreshCw className={refreshing ? "spin" : ""} size={18} /></button></div>
      </section>
      {sources.length ? <section className="camera-wall-grid" style={cameraSize.style}>{sources.map((source) => <CameraWallTile key={source.id} source={source} hidden={!cameraMatches(source, filters, bindings)} deviceId={bindings[source.id] || ""} />)}{visibleSources.length === 0 && <Empty title="No matching cameras" />}</section> : <Empty title="No camera sources" detail="Add a browser camera or IP camera source from Monitoring to build the wall." />}
      <section className="camera-wall-note"><Video size={18} /><span>Enabled cameras connect automatically while Camera Wall is open. Configure cameras and run detection in Monitoring. IP previews refresh every three seconds.</span></section>
    </>}
  </div>;
}
