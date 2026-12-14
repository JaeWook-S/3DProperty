import { test, expect } from '@playwright/test';

const mode = (page, name) => expect(page.locator('body')).toHaveAttribute('data-studio-mode', name, { timeout: 90000 });
const planBox = page => page.locator('#layout-plan').evaluate(plan => {
  const { x, y, width, height } = plan.viewBox.baseVal;
  return { x, y, width, height };
});

test('a direct interior link returns to its room plan and then the main page', async ({ page }) => {
  await page.goto('/?studio=1&home=mine&entry=interior&room=hall-pantry&studioTab=furniture&quality=light&test=1');
  await mode(page, 'interior');
  await expect(page.locator('#ix-fn-room')).toHaveValue('hall-pantry');
  await page.locator('#back-from-interior').click();
  await mode(page, 'overview');
  await expect(page.locator('#studio-room')).toHaveValue('hall-pantry');
  await page.locator('#studio-back').click();
  await mode(page, 'complex');
  await expect(page.locator('#open-my-home')).toBeVisible();
});

test('our home opens the whole interior and goes back to the selected pantry', async ({ page }) => {
  await page.goto('/?studio=1&home=mine&entry=overview&quality=light&test=1');
  await mode(page, 'overview');
  await expect(page.locator('#room-walk')).toHaveText('둘러보기');
  await expect(page.locator('#room-edit')).toHaveText('인테리어');
  await page.locator('#room-edit').click();
  await mode(page, 'interior');
  const entire = await planBox(page);
  await expect(page.locator('#ix-fn-room')).toHaveValue('');
  await page.locator('#back-from-interior').click();
  await mode(page, 'overview');
  await expect(page.locator('#studio-room')).toHaveValue('whole');
  await page.locator('#studio-room').selectOption('hall-pantry');
  await page.locator('#room-edit').click();
  await mode(page, 'interior');
  await expect(page.locator('#ix-fn-room')).toHaveValue('hall-pantry');
  await expect(page.locator('#plan-title')).toContainText('침실 2 앞 팬트리');
  const pantry = await planBox(page);
  expect(pantry.width).toBeLessThan(entire.width / 2);
  const target = await page.evaluate(() => window.__studio.inspect().contextCamera.target_m);
  expect(target[0]).toBeCloseTo(pantry.x + pantry.width / 2);
  expect(target[2]).toBeCloseTo(pantry.y + pantry.height / 2);
  await page.locator('#ix-show-unit').click();
  expect(await planBox(page)).toEqual(entire);
  await page.goBack();
  await mode(page, 'overview');
  await expect(page.locator('#studio-room')).toHaveValue('hall-pantry');
  await page.goForward();
  await mode(page, 'interior');
  expect(await planBox(page)).toEqual(entire);
});

test('home, walkthrough and interior previews each return one screen and survive reload', async ({ page }) => {
  await page.goto('/?studio=1&quality=light&input=touch&test=1');
  await mode(page, 'complex');
  await page.locator('#open-my-home').click();
  await mode(page, 'overview');
  await page.locator('#studio-room').selectOption('bedroom-2');
  await page.locator('#room-edit').click();
  await mode(page, 'interior');
  await page.getByRole('tab', { name: '마감', exact: true }).click();
  await page.getByRole('tab', { name: /견적/ }).click();
  await page.locator('#back-from-interior').click();
  await expect(page.getByRole('tab', { name: '마감', exact: true })).toHaveAttribute('aria-selected','true');
  await page.locator('#back-from-interior').click();
  await expect(page.getByRole('tab', { name: '가구', exact: true })).toHaveAttribute('aria-selected','true');
  await page.locator('#ix-walk').click();
  await mode(page, 'tour');
  await page.locator('#touch-studio-back:visible, #back-interior:visible').first().click();
  await mode(page, 'interior');
  await expect(page.locator('#ix-fn-room')).toHaveValue('bedroom-2');
  await page.reload();
  await mode(page, 'interior');
  await expect(page.locator('#ix-fn-room')).toHaveValue('bedroom-2');
  await page.locator('#back-from-interior').click();
  await mode(page, 'overview');
  await expect(page.locator('#studio-room')).toHaveValue('bedroom-2');
  await page.locator('#studio-back').click();
  await mode(page, 'complex');
  await expect(page.locator('#open-my-home')).toBeVisible();
  await page.goForward();
  await mode(page, 'overview');
  await expect(page.locator('#studio-room')).toHaveValue('bedroom-2');
});

test('a walkthrough zone opens in the editor and returns to the same walk position', async ({ page }) => {
  await page.goto('/?studio=1&entry=overview&variant=112a-expanded-archisketch&quality=light&input=touch&test=1&commonArea=1'); // 12/13: 현관 밖 둘러보기는 데모에서 숨김
  await mode(page, 'overview');
  await page.locator('#studio-room').selectOption('kitchen');
  const zone = await page.locator('#layout-plan [data-room="kitchen"]').evaluate(node => {
    const { x, y, width, height } = node.querySelector('polygon,rect').getBBox();
    return { x, y, width, height };
  });
  await page.locator('#room-walk').click();
  await mode(page, 'tour');
  await page.locator('.touch-exit').click();
  await page.evaluate(() => {
    const [x,,z] = window.__walkthrough.getState().position;
    window.__walkthrough.place(x, z, x + 1, z);
  });
  const pose = () => page.evaluate(() => {
    const { position, pitch, yaw } = window.__walkthrough.getState();
    return { position, pitch, yaw };
  });
  const original = await pose();
  await page.locator('#mode-interior').click();
  await mode(page, 'interior');
  await expect(page.locator('#plan-title')).toContainText('주방');
  const box = await planBox(page);
  expect(box.x + box.width / 2).toBeCloseTo(zone.x + zone.width / 2);
  expect(box.y + box.height / 2).toBeCloseTo(zone.y + zone.height / 2);
  const target = await page.evaluate(() => window.__studio.inspect().contextCamera.target_m);
  expect(target[0]).toBeCloseTo(zone.x + zone.width / 2);
  expect(target[2]).toBeCloseTo(zone.y + zone.height / 2);
  await page.locator('#back-from-interior').click();
  await mode(page, 'tour');
  await expect(page.locator('#studio-room')).toHaveValue('kitchen');
  const restored = await pose();
  expect(restored.position).toEqual(original.position);
  expect(restored.pitch).toBeCloseTo(original.pitch);
  expect(restored.yaw).toBeCloseTo(original.yaw);
  await page.locator('#common-area-start').click();
  await expect.poll(() => page.evaluate(() => Boolean(window.__walkthrough.getState().commonArea))).toBe(true);
  await page.locator('#touch-studio-back').click();
  await expect.poll(() => page.evaluate(() => Boolean(window.__walkthrough.getState().commonArea))).toBe(false);
  await mode(page, 'tour');
  expect((await pose()).position).toEqual(original.position);
});
