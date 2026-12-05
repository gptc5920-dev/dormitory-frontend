import { test, expect } from "@playwright/test";
import { Buffer } from "node:buffer";

for (const missing of [false, true]) {
  test(`incident evidence ${missing ? "explains a missing file and can retry" : "loads through the authenticated API"}`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("dormitory_user", JSON.stringify({ id: 1, username: "manager", role: "manager" }));
      localStorage.setItem("dormitory_token", "evidence-test-token");
    });
    const incident = { id: 102, reference: "INC-2026-0102", incident_type: "person", status: "new", details: "A person was detected.", occurred_at: "2026-12-05T06:12:00Z", source_display: "cassy", snapshot: "https://api.dormitorykc.online/api/incidents/102/evidence/" };
    let unavailable = missing;
    let requests = 0;
    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/incidents/102/evidence/") {
        requests += 1;
        expect(route.request().headers().authorization).toBe("Token evidence-test-token");
        if (unavailable) return route.fulfill({ status: 404, json: { detail: "The original evidence file is missing from server storage." } });
        return route.fulfill({ contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64") });
      }
      if (path === "/api/incidents/102/") return route.fulfill({ json: incident });
      if (path === "/api/incidents/") return route.fulfill({ json: [incident] });
      return route.fulfill({ json: [] });
    });
    await page.goto("/incidents?incident=102");
    const dialog = page.getByRole("dialog", { name: "Review INC-2026-0102" });
    if (missing) {
      await expect(dialog.getByText("The original evidence file is missing from server storage.")).toBeVisible();
      unavailable = false;
      await dialog.getByRole("button", { name: "Retry image" }).click();
    }
    const image = dialog.getByAltText("Evidence for INC-2026-0102");
    await expect(image).toHaveAttribute("src", /^blob:/);
    await expect.poll(() => image.evaluate((element) => element.naturalWidth)).toBeGreaterThan(0);
    expect(requests).toBeGreaterThanOrEqual(missing ? 2 : 1);
  });
}
