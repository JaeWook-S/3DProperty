import {test,expect} from '@playwright/test';
// Real pointer lock needs a focused browsing context and no native prompt in automated Chrome.
test.use({launchOptions:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--disable-features=KeyboardAndPointerLockPrompt']}});
test.beforeEach(async({page,context})=>{await (await context.newCDPSession(page)).send('Emulation.setFocusEmulationEnabled',{enabled:true});});
test('official location, floor selection, advisory placement and exterior context',async({page},testInfo)=>{
 test.setTimeout(240000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?studio=1&variant=112a-expanded-archisketch&test=1&quality=light');
 await expect(page.locator('body')).toHaveAttribute('data-studio-mode','complex',{timeout:90000});
 await expect(page.locator('#location-hero')).toBeVisible();
 await expect.poll(()=>page.locator('#location-hero img.official-photo').evaluate(i=>i.naturalWidth)).toBe(1920);
 await page.screenshot({path:testInfo.outputPath('01-official-location.png')});
 // #hero-building now opens the map (새로운 집 찾기); the building and floor picker opens from its own entry link.
 await page.goto('/?studio=1&entry=complex&building=109&variant=112a-expanded-archisketch&test=1&quality=light');
 await expect(page.locator('#floor-rail')).toBeVisible({timeout:90000});
 // Removed on purpose: floor 21 no longer disables 체험 평면 열기, and the rail no longer steps by wheel or opens the unit on click.
 await page.locator('#floor-range').fill('21');await page.locator('#floor-up').click();
 await expect(page.locator('#floor-value')).toContainText('22층');
 await expect(page.locator('#open-unit')).toBeEnabled();
 await page.screenshot({path:testInfo.outputPath('02-floor-22.png')});
 await page.locator('#open-unit').click();await expect(page.locator('body')).toHaveAttribute('data-studio-mode','overview');
 await page.screenshot({path:testInfo.outputPath('03-room-selection.png')});
 // The catalog stool is gone from the app; the living room's own lounge chair is the advisory-placement subject.
 await page.evaluate(()=>window.__studio.setMode('edit'));await page.locator('#selected-item').selectOption('living-lounge-chair');
 const initial=await page.evaluate(()=>window.__studio.inspect());
 const sofa=initial.items.find(i=>i.kind==='sofa');
 await page.locator('#item-x').fill(String(sofa.x));await page.locator('#item-z').fill(String(sofa.z));await page.locator('#apply-position').click();
 let state=await page.evaluate(()=>window.__studio.inspect());
 expect(state.items.find(i=>i.id==='living-lounge-chair').x).toBe(sofa.x);
 expect(state.positions.find(i=>i.id==='living-lounge-chair').position[0]).toBe(sofa.x);
 await expect(page.locator('#placement-warnings')).toContainText('다른 가구와 겹쳐');
 await page.screenshot({path:testInfo.outputPath('04-overlap-warning.png')});
 await page.locator('#save-layout').click();await page.locator('#reset-layout').click();await page.locator('#restore-layout').click();
 expect((await page.evaluate(()=>window.__studio.inspect())).items.find(i=>i.id==='living-lounge-chair').x).toBe(sofa.x);
 await page.locator('#reset-layout').click();await page.locator('#selected-item').selectOption('living-lounge-chair');await page.locator('#allow-overlap').uncheck();
 await page.locator('#item-x').fill(String(sofa.x));await page.locator('#item-z').fill(String(sofa.z));await page.locator('#apply-position').click();
 expect((await page.evaluate(()=>window.__studio.inspect())).items.find(i=>i.id==='living-lounge-chair').x).not.toBe(sofa.x);
 await page.locator('#allow-overlap').check();
 // 112A's 현관문 (door-00 at x 2.566, z 2.362) opens outward, so its swing lies just outside the entrance.
 await page.locator('#item-x').fill('2.566');await page.locator('#item-z').fill('2.1');await page.locator('#apply-position').click();
 await expect(page.locator('#placement-warnings')).toContainText('현관문 개방 범위');
 await expect(page.locator('#selected-item')).toHaveValue('living-lounge-chair');
 await page.locator('#reset-layout').click();await page.locator('#room-walk').click();
 await expect.poll(()=>page.evaluate(()=>window.__walkthrough.getState().locked)).toBe(true);
 expect((await page.evaluate(()=>window.__studio.inspect())).exteriorVisible).toBe(true);
 await page.evaluate(()=>{window.__walkthrough.place(6.5,7.5,6.5,15);document.exitPointerLock();});
 await page.screenshot({path:testInfo.outputPath('05-exterior-reference.png')});
 await expect(page.getByRole('checkbox',{name:'창밖 풍경 보기'})).toHaveCount(0);
 await page.locator('#studio-room').selectOption('entrance');await page.locator('#room-walk').click();
 await expect.poll(()=>page.evaluate(()=>window.__walkthrough.getState().locked)).toBe(true);
 expect(await page.evaluate(()=>window.__walkthrough.getState().standing)).toBe(true);
 await page.evaluate(()=>document.exitPointerLock());
 await page.locator('.studio-brand').click();await expect(page.locator('#location-hero')).toBeVisible();
 expect(errors).toEqual([]);
});
