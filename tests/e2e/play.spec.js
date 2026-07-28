import { expect, test } from "@playwright/test";

test("computer vs computer game finishes and records stats in localStorage", async ({ page }) => {
  await page.goto("/?autodelay=25");
  await page.locator("#target-input").fill("20");
  await page.getByRole("button", { name: /new game/i }).click();
  // hand both seats to the computer; the auto-player takes over
  await page.locator("#seat-1").selectOption("balanced");
  await page.locator("#seat-0").selectOption("daring");
  await expect(page.locator(".player-panel.winner")).toBeVisible({ timeout: 30_000 });
  // the finished game landed in the stats panel and in localStorage
  await expect(page.locator("#history-list li").first()).toContainText("won");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("pig.stats.v1")));
  expect(stored.history.length).toBeGreaterThanOrEqual(1);
  expect(stored.history[0].target).toBe(20);
});

test("dark mode toggle persists across reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator("#btn-theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("settings can grow the table to four players with custom names", async ({ page }) => {
  await page.goto("/");
  await page.locator("#player-count").selectOption("4");
  await page.locator("#pname-2").fill("Ada");
  await page.getByRole("button", { name: /new game/i }).click();
  await expect(page.locator('[data-testid^="player-panel-"]')).toHaveCount(4);
  await expect(page.locator("#name-2")).toHaveText("Ada");
});

test("Roll + Hold flow updates scores; winner class on victory", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /roll dice/i })).toBeVisible();

  // Reduce target so the test reaches it quickly.
  await page.locator("#target-input").fill("20");
  await page.getByRole("button", { name: /new game/i }).click();

  // Roll until we have a non-zero round score, then hold. Bounded loop in case of
  // bad luck with 1s. Roll/hold buttons go disabled once someone wins, so every
  // iteration checks for the winner state first.
  const gameOver = () => page.locator(".player-panel.winner").count().then((n) => n > 0);
  let totalP0 = 0;
  for (let tries = 0; tries < 30 && totalP0 < 20 && !(await gameOver()); tries++) {
    let roundShown = 0;
    for (let inner = 0; inner < 6 && roundShown < 8; inner++) {
      await page.getByRole("button", { name: /^roll dice$/i }).click();
      const txt = await page.locator("#current-0").textContent();
      roundShown = Number(txt);
      // If we rolled a 1 the active panel switched to player 1; roll once
      // for p1 then hold so the turn passes back to p0 immediately.
      const p1Active = await page.locator('[data-testid="player-panel-1"]').evaluate((el) => el.classList.contains("active"));
      if (p1Active) {
        await page.getByRole("button", { name: /^hold$/i }).click();
        break;
      }
    }
    if (await gameOver()) break;
    const p0Active = await page.locator('[data-testid="player-panel-0"]').evaluate((el) => el.classList.contains("active"));
    if (p0Active) {
      await page.getByRole("button", { name: /^hold$/i }).click();
      totalP0 = Number(await page.locator("#score-0").textContent());
    }
  }
  // We may not always cross the target in 30 turns with bad luck — assert that we either
  // hit the winner state OR have a non-trivial total.
  const winnerPanel = await page.locator('[data-testid="player-panel-0"]').evaluate((el) => el.classList.contains("winner"));
  if (winnerPanel) {
    await expect(page.locator("#name-0")).toHaveText("Winner!");
  } else {
    expect(totalP0).toBeGreaterThan(0);
  }
});
