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

test("monitoring camera cards keep headers aligned and controls inside each card", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem("dormitory_user", JSON.stringify({ username: "manager", role: "manager" }));
    localStorage.setItem("dormitory_monitoring_camera_size", "small");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/camera-sources/") return route.fulfill({ json: [
      { id: 1, name: "East Wing Entrance", location: "Ground floor", source_type: "webcam", is_enabled: true },
      { id: 2, name: "Main gate", location: "Front door with a longer location description", source_type: "ip_camera", has_stream_url: true, is_enabled: true },
      { id: 3, name: "A particularly long camera name for the courtyard", location: "Outside", source_type: "ip_camera", has_stream_url: true, is_enabled: true },
    ] });
    if (path === "/api/monitoring/status/") return route.fulfill({ json: { mode: "Test", notice: "Ready" } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/monitoring");
  const cards = page.locator(".camera-stream-card");
  await expect(cards).toHaveCount(3);
  const headers = await cards.locator(".camera-stream-heading").evaluateAll((elements) => elements.map((element) => ({ top: element.getBoundingClientRect().top, height: element.getBoundingClientRect().height })));
  expect(new Set(headers.map((item) => item.height)).size).toBe(1);
  const stages = await cards.locator(".camera-stage").evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().top));
  expect(new Set(stages).size).toBe(1);
  for (const card of await cards.all()) {
    const cardBox = await card.boundingBox();
    const buttonBox = await card.getByRole("button", { name: /Configure/ }).boundingBox();
    expect(buttonBox.x).toBeGreaterThanOrEqual(cardBox.x);
    expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
  }
  await page.setViewportSize({ width: 320, height: 800 });
  for (const card of await cards.all()) {
    const box = await card.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    const button = await card.getByRole("button", { name: /Configure/ }).boundingBox();
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
