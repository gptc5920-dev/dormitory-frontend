import { test, expect } from "@playwright/test";

test("a webcam preview opened on one device is visible on another", async ({ browser }) => {
  const publisher = await browser.newContext();
  const viewer = await browser.newContext();
  await publisher.addInitScript(() => {
    localStorage.setItem("dormitory_user", JSON.stringify({ username: "manager", role: "manager" }));
    localStorage.setItem("dormitory_camera_device_bindings", JSON.stringify({ 1: "local-camera" }));
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 320; canvas.height = 240;
      canvas.getContext("2d").fillRect(0, 0, 320, 240);
      return canvas.captureStream(1);
    } });
  });
  await viewer.addInitScript(() => localStorage.setItem("dormitory_user", JSON.stringify({ username: "manager", role: "manager" })));
  let published = false;
  const routeApi = async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/monitoring/status/") return route.fulfill({ json: { mode: "Test", notice: "Ready" } });
    if (path === "/api/camera-sources/") return route.fulfill({ json: [{ id: 1, name: "Lobby webcam", location: "Lobby", source_type: "webcam", is_enabled: true }] });
    if (path === "/api/camera-sources/1/shared-frame/") {
      if (route.request().method() === "POST") { published = true; return route.fulfill({ status: 204 }); }
      return route.fulfill({ json: { image: published ? "data:image/jpeg;base64,AA==" : null } });
    }
    return route.fulfill({ json: [] });
  };
  await publisher.route("**/api/**", routeApi);
  await viewer.route("**/api/**", routeApi);
  const remote = await viewer.newPage();
  await remote.goto("/camera-wall");
  await expect(remote.getByText("Waiting for camera").first()).toBeVisible();
  const local = await publisher.newPage();
  await local.goto("/camera-wall");
  await expect.poll(() => published).toBe(true);
  await expect(remote.locator(".camera-wall-live")).toBeVisible({ timeout: 10000 });
  await expect(remote.getByAltText("Lobby webcam live preview")).toHaveAttribute("src", /^data:image\/jpeg/);
  await remote.getByRole("navigation").getByRole("link", { name: "Monitoring", exact: true }).click();
  await expect(remote.getByAltText("Lobby webcam shared preview")).toBeVisible();
  await expect(remote.getByText("Shared preview. Camera and detection controls are on the connected device.")).toBeVisible();
  await publisher.close();
  await viewer.close();
});
