import { test, expect } from "@playwright/test";

test("enable and disable push for this device", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("dormitory_user", JSON.stringify({ id: 1, username: "manager", role: "manager" }));
    window.Notification = class { static permission = "granted"; static async requestPermission() { return "granted"; } };
    window.PushManager = function PushManager() {};
    let current = null;
    const registration = { pushManager: {
      async getSubscription() { return current; },
      async subscribe() {
        current = { endpoint: "https://fcm.googleapis.com/fcm/send/test", toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "key", auth: "auth" } }; }, async unsubscribe() { current = null; } };
        return current;
      },
    } };
    Object.defineProperty(navigator, "serviceWorker", { value: { register: async () => registration, ready: Promise.resolve(registration), getRegistration: async () => registration } });
  });
  const methods = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me/") return route.fulfill({ json: { id: 1, username: "manager", first_name: "", last_name: "", email: "", role: "manager", desktop_alerts: true } });
    if (path === "/api/push/config/") return route.fulfill({ json: { enabled: true, public_key: "BA" } });
    if (path === "/api/push/subscription/") { methods.push(route.request().method()); return route.fulfill({ status: 204 }); }
    return route.fulfill({ json: [] });
  });
  await page.goto("/settings");
  await page.getByRole("button", { name: "Enable push on this device" }).click();
  await expect(page.getByText("Push enabled on this device", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Disable push" }).click();
  await expect(page.getByText("Push not enabled on this device", { exact: true })).toBeVisible();
  expect(methods).toEqual(["POST", "DELETE"]);
});
