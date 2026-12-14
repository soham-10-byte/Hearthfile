import { test, expect, Page } from "@playwright/test";

function parsePngDimensions(buffer: Buffer): { width: number; height: number } {
  // PNG signature is 8 bytes; IHDR chunk starts at byte 8 (4 len + 4 'IHDR' + 4 width + 4 height)
  const pngSignature = "89504e470d0a1a0a";
  if (buffer.subarray(0, 8).toString("hex") !== pngSignature) {
    throw new Error("Invalid PNG signature");
  }
  const chunkType = buffer.subarray(12, 16).toString("ascii");
  if (chunkType !== "IHDR") {
    throw new Error(`Expected IHDR chunk, got ${chunkType}`);
  }
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

async function registerFreshUser(page: Page, label: string) {
  const uniqueSuffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const email = `audit_${label}_${uniqueSuffix}@example.com`;
  const password = "StrongPassword123!";

  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your Hearthfile account" })).toBeVisible();
  await page.waitForLoadState("networkidle");

  const nameInput = page.getByPlaceholder("e.g. Priya Sharma");
  const isLegacyRegisterVisible = await nameInput.isVisible({ timeout: 3000 }).catch(() => false);
  if (!isLegacyRegisterVisible) {
    throw new Error(
      "Clerk <SignUp /> widget is active (VITE_CLERK_PUBLISHABLE_KEY configured in workspace .env); legacy /register form is not rendered, so unseeded authenticated E2E registration is blocked without Clerk credentials."
    );
  }

  await nameInput.fill(`Audit Tester ${label}`);
  await page.getByPlaceholder("e.g. priya@example.com").fill(email);
  await page.getByPlaceholder("Create a strong password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Your appliances" })).toBeVisible();
}

test.describe("Hearthfile Rebrand Acceptance & Accessibility Audit", () => {
  test("1. Brand assets and web app manifest match Hearthfile spec", async ({ page }) => {
    const markRes = await page.request.get("/brand/mark.svg");
    expect(markRes.status()).toBe(200);
    const markSvg = await markRes.text();
    expect(markSvg).toContain('aria-label="Hearthfile"');
    expect(markSvg).toContain("#14483F");
    expect(markSvg).toContain("#F3F6F4");
    expect(markSvg).toContain("#F2A81D");
    expect(markSvg).toContain("<rect");

    const faviconSvgRes = await page.request.get("/favicon.svg");
    expect(faviconSvgRes.status()).toBe(200);
    const faviconSvg = await faviconSvgRes.text();
    expect(faviconSvg).toContain("<svg");
    expect(faviconSvg).not.toContain("<rect");

    const expectedIcons: Array<{ path: string; width: number; height: number }> = [
      { path: "/icons/favicon-16x16.png", width: 16, height: 16 },
      { path: "/icons/icon-32.png", width: 32, height: 32 },
      { path: "/icons/apple-touch-icon.png", width: 180, height: 180 },
      { path: "/icons/icon-192.png", width: 192, height: 192 },
      { path: "/icons/icon-512.png", width: 512, height: 512 },
    ];

    for (const icon of expectedIcons) {
      const res = await page.request.get(icon.path);
      expect(res.status(), `Asset ${icon.path} should return 200`).toBe(200);
      const buf = await res.body();
      const dims = parsePngDimensions(buf);
      expect(dims.width, `${icon.path} width`).toBe(icon.width);
      expect(dims.height, `${icon.path} height`).toBe(icon.height);
    }

    const manifestRes = await page.request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestText = await manifestRes.text();
    expect(manifestText.toLowerCase()).not.toContain("homevault");
    const manifest = JSON.parse(manifestText);
    expect(manifest.name).toBe("Hearthfile");
    expect(manifest.short_name).toBe("Hearthfile");
    expect(manifest.theme_color).toBe("#14483F");
    expect(manifest.background_color).toBe("#F3F6F4");
  });

  test("2. Zero user-facing HomeVault text across title, manifest, and rendered pages", async ({
    page,
  }) => {
    const publicRoutes = ["/login", "/register"];
    for (const route of publicRoutes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const title = await page.title();
      expect(title).toContain("Hearthfile");
      expect(title.toLowerCase()).not.toContain("homevault");
      const bodyText = await page.locator("body").innerText();
      expect(bodyText.toLowerCase(), `No HomeVault copy on ${route}`).not.toContain("homevault");
    }

    await registerFreshUser(page, "copy");

    const protectedRoutes = ["/", "/drafts", "/notifications", "/settings"];
    for (const route of protectedRoutes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const title = await page.title();
      expect(title).toContain("Hearthfile");
      expect(title.toLowerCase()).not.toContain("homevault");
      const bodyText = await page.locator("body").innerText();
      expect(bodyText.toLowerCase(), `No HomeVault copy on ${route}`).not.toContain("homevault");
    }
  });

  test("3. Computed text contrast >= 4.5:1 in light and [data-theme='dark'] themes", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");

    const pairs = [
      { name: "body text on --bg", fg: "--text", bg: "--bg" },
      { name: "body text on --surface", fg: "--text", bg: "--surface" },
      { name: "muted text on --bg", fg: "--text-muted", bg: "--bg" },
      { name: "muted text on --surface", fg: "--text-muted", bg: "--surface" },
      { name: "primary button (--on-primary on --primary)", fg: "--on-primary", bg: "--primary" },
      { name: "covered pill (--covered on --covered-bg)", fg: "--covered", bg: "--covered-bg" },
      { name: "expiring pill (--expiring on --expiring-bg)", fg: "--expiring", bg: "--expiring-bg" },
      { name: "expired pill (--expired on --expired-bg)", fg: "--expired", bg: "--expired-bg" },
    ];

    for (const theme of ["light", "dark"] as const) {
      await page.evaluate((t) => {
        document.documentElement.setAttribute("data-theme", t);
        document.documentElement.classList.toggle("dark", t === "dark");
      }, theme);

      const results = await page.evaluate((tokenPairs) => {
        function parseRgb(cssColor: string): [number, number, number] {
          const match = cssColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
          if (!match) throw new Error(`Unable to parse color: ${cssColor}`);
          return [Number(match[1]), Number(match[2]), Number(match[3])];
        }

        function relativeLuminance([r, g, b]: [number, number, number]): number {
          const channel = (c: number) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          };
          return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
        }

        function contrastRatio(fgCss: string, bgCss: string): number {
          const l1 = relativeLuminance(parseRgb(fgCss));
          const l2 = relativeLuminance(parseRgb(bgCss));
          const lighter = Math.max(l1, l2);
          const darker = Math.min(l1, l2);
          return (lighter + 0.05) / (darker + 0.05);
        }

        return tokenPairs.map((pair) => {
          const el = document.createElement("span");
          el.textContent = "Contrast sample";
          el.style.color = `var(${pair.fg})`;
          el.style.backgroundColor = `var(${pair.bg})`;
          document.body.appendChild(el);
          const cs = getComputedStyle(el);
          const ratio = contrastRatio(cs.color, cs.backgroundColor);
          const fgResolved = cs.color;
          const bgResolved = cs.backgroundColor;
          el.remove();
          return {
            name: pair.name,
            fgResolved,
            bgResolved,
            ratio: Number(ratio.toFixed(2)),
          };
        });
      }, pairs);

      for (const r of results) {
        console.log(`[CONTRAST][${theme}] ${r.name}: ${r.ratio}:1 (${r.fgResolved} on ${r.bgResolved})`);
        expect(r.ratio, `[${theme}] ${r.name} contrast ratio`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("4. Keyboard usability: Tab through /login and / with visible :focus-visible outline", async ({
    page,
  }) => {
    async function verifyTabFocus(routeLabel: string, steps: number) {
      let verifiedCount = 0;
      for (let i = 0; i < steps; i++) {
        await page.keyboard.press("Tab");
        const activeInfo = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const cs = getComputedStyle(el);
          const isFocusVisible = el.matches(":focus-visible");
          return {
            tag: el.tagName.toLowerCase(),
            text: (el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").slice(0, 40),
            isFocusVisible,
            outlineStyle: cs.outlineStyle,
            outlineWidth: cs.outlineWidth,
          };
        });

        if (activeInfo && activeInfo.isFocusVisible) {
          console.log(
            `[FOCUS][${routeLabel}] <${activeInfo.tag}> "${activeInfo.text}" outline=${activeInfo.outlineWidth} ${activeInfo.outlineStyle}`
          );
          expect(activeInfo.outlineStyle, `${routeLabel} focused ${activeInfo.tag} outlineStyle`).not.toBe("none");
          expect(
            parseFloat(activeInfo.outlineWidth),
            `${routeLabel} focused ${activeInfo.tag} outlineWidth`
          ).toBeGreaterThanOrEqual(2);
          verifiedCount++;
        }
      }
      expect(verifiedCount, `${routeLabel} should verify >= 3 keyboard focus-visible targets`).toBeGreaterThanOrEqual(3);
    }

    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in to Hearthfile" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await verifyTabFocus("/login", 6);

    await registerFreshUser(page, "kbd");
    await verifyTabFocus("/", 8);
  });

  test("5. 360x800 mobile layout check has zero horizontal overflow across key routes", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });

    for (const route of ["/login", "/register"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      console.log(`[360px][${route}] scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth}`);
      expect(metrics.scrollWidth, `No horizontal overflow on ${route}`).toBeLessThanOrEqual(
        metrics.innerWidth
      );
    }

    await registerFreshUser(page, "mobile");

    // Seed an appliance with warranty info so /appliances/:id renders full detail view
    const futureDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const createRes = await page.request.post("/api/appliances", {
      data: {
        name: "Bosch Dishwasher",
        brand: "Bosch",
        model: "SMS66GI01I",
        serialNumber: "BOSCH-998811",
        category: "other",
        purchase: {
          date: "2025-01-15",
          seller: "Reliance Digital",
          amount: 42990,
          currency: "INR",
        },
        warranty: {
          durationMonths: 24,
          endDate: futureDate,
        },
      },
    });
    expect(createRes.ok()).toBeTruthy();
    const created = await createRes.json();
    const applianceId = created.appliance?.id || created.id;
    expect(applianceId).toBeTruthy();

    const routesToCheck = [
      "/",
      `/appliances/${applianceId}`,
      "/drafts",
      "/notifications",
      "/settings",
      "/admin/llm-usage",
    ];

    for (const route of routesToCheck) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      // Allow responsive layout & async query renders to settle
      await page.waitForTimeout(300);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      console.log(`[360px][${route}] scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth}`);
      expect(metrics.scrollWidth, `No horizontal overflow on ${route}`).toBeLessThanOrEqual(
        metrics.innerWidth
      );
    }
  });
});
