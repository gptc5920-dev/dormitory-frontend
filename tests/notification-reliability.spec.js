import { test, expect } from "@playwright/test";

const account = { id: 8, username: "manager", first_name: "Alex", last_name: "Tan", email: "alex@example.com", role: "manager", desktop_alerts: true };
const incident = { id: 42, reference: "INC-42", incident_type: "possible_fire", source_display: "Lobby" };

async function setup(page, { mobile = false } = {}) {
  await page.addInitScript(({ user, mobile }) => {
    if (!localStorage.getItem("dormitory_user")) localStorage.setItem("dormitory_user", JSON.stringify(user));
    window.desktopNotifications = [];
    window.Notification = class {
      static permission = "granted";
      constructor(title) {
        if (mobile) throw new TypeError("Use ServiceWorkerRegistration.showNotification");
        window.desktopNotifications.push(title); window.lastDesktopNotification = this;
      }
      close() { this.closed = true; }
    };
    // A pending worker must not hold up desktop notifications.
    const registration = { showNotification: async (title) => { window.desktopNotifications.push(title); } };
    Object.defineProperty(navigator, "serviceWorker", { value: { register: async () => registration, ready: mobile ? Promise.resolve(registration) : new Promise(() => {}) } });
  }, { user: account, mobile });
  let currentAccount = { ...account };
  let available = false;
  let failed = false;
  const cursors = [];
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me/") {
      if (route.request().method() === "PATCH") currentAccount = { ...currentAccount, ...route.request().postDataJSON() };
      return route.fulfill({ json: currentAccount });
    }
    if (url.pathname === "/api/incidents/alerts/") {
      const after = url.searchParams.get("after");
      cursors.push(after);
      if (failed && after !== null) return route.fulfill({ status: 503, json: { detail: "Temporarily offline." } });
      return route.fulfill({ json: after === null ? { cursor: 41, results: [] } : available && Number(after) < 42 ? { cursor: 42, results: [incident] } : { cursor: Number(after), results: [] } });
    }
    if (url.pathname === "/api/incidents/42/") return route.fulfill({ json: { ...incident, status: "new" } });
    return route.fulfill({ json: [] });
  });
  return { cursors, release: () => { available = true; }, fail: (value) => { failed = value; } };
}

async function waitForCursor(page, value) {
  await expect.poll(() => page.evaluate(() => Object.entries(localStorage).find(([key]) => key.startsWith("dormitory_camera_alert_cursor:"))?.[1])).toBe(String(value));
}

test("resumes the alert feed after reload and desktop alerts do not wait for a worker", async ({ page }) => {
  const feed = await setup(page);
  await page.goto("/rooms");
  await waitForCursor(page, 41);
  const initialRequests = feed.cursors.length;
  feed.release();
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Review INC-42");
  await expect.poll(() => page.evaluate(() => window.desktopNotifications.length)).toBe(1);
  expect(feed.cursors.slice(initialRequests).every((cursor) => cursor !== null)).toBe(true);
  await waitForCursor(page, 42);
  const beforeFocus = feed.cursors.length;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => feed.cursors.length).toBeGreaterThan(beforeFocus);
  await expect(page.getByRole("button", { name: "Camera notifications, 1 unread" })).toBeVisible();
  expect(await page.evaluate(() => window.desktopNotifications.length)).toBe(1);
  await page.evaluate(() => window.lastDesktopNotification.onclick());
  await expect(page.getByRole("dialog", { name: "Review INC-42" })).toBeVisible();
  expect(await page.evaluate(() => window.lastDesktopNotification.closed)).toBe(true);
  expect(await page.evaluate(() => window.desktopNotifications.length)).toBe(1);
});

test("mobile browsers use the service worker when the notification constructor is unsupported", async ({ page }) => {
  const feed = await setup(page, { mobile: true });
  await page.goto("/rooms");
  await waitForCursor(page, 41);
  feed.release();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("alert")).toContainText("Review INC-42");
  await expect.poll(() => page.evaluate(() => window.desktopNotifications.length)).toBe(1);
});

test("changing preferences keeps the cursor and applies the latest desktop setting", async ({ page }) => {
  const feed = await setup(page);
  await page.goto("/settings");
  await waitForCursor(page, 41);
  const bootstraps = feed.cursors.filter((cursor) => cursor === null).length;
  await page.getByLabel("Device camera alerts").uncheck();
  await page.getByRole("button", { name: "Save notifications" }).click();
  await expect(page.getByRole("status")).toHaveText("Notification preference saved.");
  feed.release();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("alert")).toContainText("Review INC-42");
  expect(feed.cursors.filter((cursor) => cursor === null)).toHaveLength(bootstraps);
  expect(await page.evaluate(() => window.desktopNotifications.length)).toBe(0);
});

test("reconnect retries from the last cursor and keeps unread alerts available", async ({ page }) => {
  const feed = await setup(page);
  await page.goto("/rooms");
  await waitForCursor(page, 41);
  const requests = feed.cursors.length;
  feed.fail(true);
  feed.release();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => feed.cursors.length).toBeGreaterThan(requests);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await waitForCursor(page, 41);
  feed.fail(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  const toast = page.getByRole("alert").filter({ hasText: "Review INC-42" });
  await expect(toast).toBeVisible();
  await waitForCursor(page, 42);
  expect(feed.cursors.filter((cursor) => cursor !== null).every((cursor) => Number(cursor) >= 41)).toBe(true);
  await page.getByRole("button", { name: "Camera notifications, 1 unread" }).click();
  await expect(page.getByRole("dialog").getByText("Unread", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Review incident" })).toHaveAttribute("href", "/incidents?incident=42");
});
