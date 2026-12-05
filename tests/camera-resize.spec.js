import { test, expect } from "@playwright/test";

test("camera size changes the layout and survives reload", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.addInitScript(() => localStorage.setItem("dormitory_user", JSON.stringify({ username: "manager", role: "manager" })));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/camera-sources/") return route.fulfill({ json: [{ id: 1, name: "Lobby", location: "Lobby", source_type: "webcam", is_enabled: true }] });
    if (path === "/api/camera-sources/1/shared-frame/") return route.fulfill({ json: { image: null } });
    if (path === "/api/monitoring/status/") return route.fulfill({ json: { mode: "Test", notice: "Ready" } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/camera-wall");
  const tile = page.locator(".camera-wall-tile");
  await expect(tile).toBeVisible();
  const initial = await tile.boundingBox();
  await page.getByLabel("Camera size").selectOption("large");
  const larger = await tile.boundingBox();
  expect(larger.width).toBeGreaterThan(initial.width);
  await page.reload();
  await expect(page.getByLabel("Camera size")).toHaveValue("large");
  await page.getByRole("navigation").getByRole("link", { name: "Monitoring", exact: true }).click();
  await page.getByLabel("Camera size").selectOption("small");
  await expect(page.locator(".camera-stream-card")).toHaveCSS("width", "260px");
  await page.setViewportSize({ width: 320, height: 800 });
  const box = await page.locator(".camera-stream-card").boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});
