// The smoke test's daily run: card, a real run to its result screen, and back home.
const RESULT = '.card.result:is(.win, .lose)';

export async function dailyRun(page, shots, problems) {
  await page.click('.home .home-daily');
  await page.screenshot({ path: `${shots}/daily-card.png` });
  await page.click('.card-play');
  await page.waitForTimeout(2000);
  const box = await page.locator('#game').boundingBox();
  if (!box) throw new Error('no canvas');
  // Drop in one spot until the run is decided (lost or, on an easy day, won).
  for (let i = 0; i < 200 && !(await page.locator(RESULT).isVisible()); i++) {
    await page.mouse.click(box.x + box.width * 0.5, box.y + 200);
    await page.waitForTimeout(450);
  }
  await page.waitForSelector(RESULT, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shots}/daily-result.png` });
  const lost = (await page.locator('.card.result.lose').count()) > 0;
  console.log(`daily: ${lost ? 'lost' : 'won'}`);
  if (lost && !(await page.locator(`${RESULT} .retry-strip`).isVisible()))
    problems.push('lost daily does not show that it can be retried');
  // Lost: Try again, Home. Won: Done, Play again.
  await page
    .locator(`${RESULT} button.big`)
    .nth(lost ? 1 : 0)
    .click();
  await page.waitForSelector('.home .home-daily', { state: 'visible', timeout: 20000 });
}
