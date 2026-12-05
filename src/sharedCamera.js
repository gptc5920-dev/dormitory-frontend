import { api } from "./api";

// The server keeps only the latest preview and refuses stale frames.
export function publishCameraPreview(video, sourceId, onError = () => {}) {
  let stopped = false;
  let timer;
  const canvas = document.createElement("canvas");
  async function publish() {
    try {
      if (video.videoWidth && video.videoHeight) {
        const scale = Math.min(1, 640 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.7));
        if (blob && !stopped) {
          const body = new FormData();
          body.append("frame", blob, "preview.jpg");
          await api(`/camera-sources/${sourceId}/shared-frame/`, { method: "POST", body, timeout: 10000 });
          if (!stopped) onError("");
        }
      }
    } catch (error) { if (!stopped) onError(error.message); }
    if (!stopped) timer = setTimeout(publish, 2000);
  }
  publish();
  return () => { stopped = true; clearTimeout(timer); };
}
