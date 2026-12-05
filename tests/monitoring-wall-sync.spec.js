import { test, expect } from "@playwright/test";

test("monitoring keeps detecting while the camera wall shows its shared webcam", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("dormitory_user", JSON.stringify({ username: "manager", role: "manager" }));
    localStorage.setItem("dormitory_camera_device_bindings", JSON.stringify({ 1: "camera-1" }));
    window.openCount = 0;
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
      window.openCount += 1;
      const canvas = document.createElement("canvas");
      canvas.width = 320; canvas.height = 240;
      canvas.getContext("2d").fillRect(0, 0, 320, 240);
      return canvas.captureStream(1);
    } });
  });
  let scans = 0;
  let published = false;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/monitoring/status/") return route.fulfill({ json: { mode: "Test", notice: "Ready" } });
    if (path === "/api/camera-sources/") return route.fulfill({ json: [{ id: 1, name: "Lobby webcam", location: "Lobby", source_type: "webcam", is_enabled: true }] });
    if (path === "/api/monitoring/detect-frame/") {
      scans += 1;
      return route.fulfill({ json: { frame: { width: 320, height: 240 }, detections: [], faces: [], incidents_created: [] } });
    }
    if (path === "/api/camera-sources/1/shared-frame/") {
      if (route.request().method() === "POST") { published = true; return route.fulfill({ status: 204 }); }
      return route.fulfill({ json: { image: published ? "data:image/jpeg;base64,AA==" : null } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/monitoring");
  await page.locator(".camera-stream-card").getByRole("button", { name: "Start stream" }).click();
  await expect.poll(() => scans).toBeGreaterThan(0);
  await expect.poll(() => published).toBe(true);
  const initialScans = scans;
  const initialOpens = await page.evaluate(() => window.openCount);
  await page.getByRole("navigation").getByRole("link", { name: "Camera Wall" }).click();
  await expect(page.getByAltText("Lobby webcam live preview")).toBeVisible();
  await expect.poll(() => scans).toBeGreaterThan(initialScans);
  expect(await page.evaluate(() => window.openCount)).toBe(initialOpens);
  await page.getByRole("navigation").getByRole("link", { name: "Monitoring", exact: true }).click();
  await expect(page.locator(".camera-stream-card").getByRole("button", { name: "Stop detection" })).toBeVisible();
});
