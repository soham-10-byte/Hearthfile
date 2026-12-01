import { test, expect } from "@playwright/test";

// Valid 1x1 transparent PNG buffer (magic bytes verified by file-type)
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test("E2E Smoke (Rule H5): Register -> Upload Bill -> AI Review -> Confirm -> Dashboard", async ({ page }) => {
  const uniqueSuffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const email = `e2e_user_${uniqueSuffix}@example.com`;
  const password = "StrongPassword123!";

  // 1. Register a new account
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your vault" })).toBeVisible();

  await page.getByPlaceholder("e.g. Priya Sharma").fill("E2E Smoke Tester");
  await page.getByPlaceholder("e.g. priya@example.com").fill(email);
  await page.getByPlaceholder("Create a strong password").fill(password);
  await page.getByRole("button", { name: "Register" }).click();

  // Verify redirect to dashboard
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Your Appliances" })).toBeVisible();

  // 2. Open Upload Document modal and upload sample invoice PNG
  await page.getByRole("button", { name: "Upload Document" }).click();
  await expect(page.getByRole("button", { name: "Bill / Invoice" })).toBeVisible();

  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({
    name: "sample_invoice.png",
    mimeType: "image/png",
    buffer: Buffer.from(SAMPLE_PNG_BASE64, "base64"),
  });

  await expect(page.getByText("sample_invoice.png")).toBeVisible();
  await page.getByRole("button", { name: "Upload File" }).click();

  // 3. Verify navigation to Extraction Review screen and mocked AI extracted values
  await expect(page).toHaveURL(/\/documents\/.*\/review/);
  await expect(page.getByRole("button", { name: "Confirm & Save Appliance" })).toBeVisible({ timeout: 15000 });

  // Wait for MockGateway extraction to populate Product Name
  const nameInput = page.locator('form input[type="text"]').first();
  await expect(nameInput).toHaveValue("Samsung Ecobubble Front Load", { timeout: 15000 });

  // 4. Confirm & Save Appliance
  await page.getByRole("button", { name: "Confirm & Save Appliance" }).click();

  // 5. Verify appliance appears on dashboard (or appliance detail redirect, then dashboard)
  await page.waitForURL((url) => url.pathname === "/" || url.pathname.startsWith("/appliances/"));
  await page.goto("/");

  await expect(page.getByText("Samsung Ecobubble Front Load").first()).toBeVisible();
  await expect(page.getByText(/Samsung/).first()).toBeVisible();
});
