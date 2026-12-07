import { test, expect } from "@playwright/test";

test("incident pages preserve selection across pages and filters reset the page", async ({ page }) => {
  let items = Array.from({ length: 23 }, (_, i) => ({ id: i + 1, reference: `INC-${String(i + 1).padStart(3, "0")}`, incident_type: "manual", status: "new", details: "Test", source_display: "Lobby", occurred_at: "2026-10-27T12:00:00Z" }));
  const deleted = [];
  await page.addInitScript(() => {
    localStorage.setItem("dormitory_user", JSON.stringify({ id: 1, username: "manager", role: "manager" }));
    localStorage.setItem("dormitory_token", "test-token");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/incidents/") return route.fulfill({ json: items });
    const match = path.match(/^\/api\/incidents\/(\d+)\/$/);
    if (match && route.request().method() === "DELETE") { const id = Number(match[1]); deleted.push(id); items = items.filter((item) => item.id !== id); return route.fulfill({ status: 204 }); }
    return route.fulfill({ json: [] });
  });
  await page.goto("/incidents");
  const nav = page.getByRole("navigation", { name: "Incidents pagination" });
  await expect(nav).toContainText("Showing 1–10 of 23");
  await page.getByLabel("Select INC-001").check();
  await nav.getByRole("button", { name: "Next" }).click();
  await expect(nav).toContainText("Showing 11–20 of 23");
  await page.getByLabel("Select INC-011").check();
  await page.getByRole("button", { name: "Delete selected (2)" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete selected incidents" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(deleted.sort((a, b) => a - b)).toEqual([1, 11]);
  await page.getByLabel("Search incidents").fill("INC-023");
  await expect(page.getByRole("cell", { name: "INC-023", exact: true })).toBeVisible();
  await page.getByLabel("Search incidents").fill("");
  await expect(nav).toContainText("Showing 1–10 of 21");
});
