import { test, expect } from "@playwright/test";

test("a signed-in device receives a new incident detected elsewhere", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("dormitory_user", JSON.stringify({ username: "manager", role: "manager" }));
  });
  let polls = 0;
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/incidents/alerts/") {
      polls += 1;
      return route.fulfill({ json: polls === 1 ? { cursor: 4, results: [] } : {
        cursor: 5, results: [{ id: 5, reference: "INC-5", incident_type: "possible_fire", source_display: "Lobby" }],
      } });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/rooms");
  const alert = page.getByRole("alert").filter({ hasText: "possible fire at Lobby" });
  await expect(alert).toBeVisible({ timeout: 12000 });
  await expect(alert.getByRole("link", { name: "Review incident" })).toHaveAttribute("href", "/incidents?incident=5");
});
