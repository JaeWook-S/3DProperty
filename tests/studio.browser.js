import {test,expect} from '@playwright/test';
// Real pointer lock needs a focused browsing context and no native prompt in automated Chrome.
test.use({launchOptions:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--disable-features=KeyboardAndPointerLockPrompt']}});
test.beforeEach(async({page,context})=>{await (await context.newCDPSession(page)).send('Emulation.setFocusEmulationEnabled',{enabled:true});});
test('complex to unit, live 2D/3D placement, persistence and room walkthrough',async({page},testInfo)=>{
 test.setTimeout(240000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?studio=1&entry=complex&building=109&variant=112a-expanded-archisketch&test=1&quality=light');
 await expect(page.locator('body')).toHaveAttribute('data-studio-mode','complex',{timeout:90000});
 await page.screenshot({path:testInfo.outputPath('01-complex.png')});
 await page.locator('#open-unit').click();
 await expect(page.locator('body')).toHaveAttribute('data-studio-mode','overview');
 await page.screenshot({path:testInfo.outputPath('02-unit-plan.png')});
 await expect(page.locator('#studio-room option[value="living"]')).toHaveText('거실');
 await page.locator('#studio-room').selectOption('living');await page.evaluate(()=>window.__studio.setMode('edit'));
 await page.locator('#selected-item').selectOption('living-coffee-table');
 const before=await page.evaluate(()=>window.__studio.inspect());
 const table=before.items.find(i=>i.id==='living-coffee-table');
 const dragPoints=await page.evaluate(({x,z})=>{const m=document.getElementById('layout-plan').getScreenCTM();return [new DOMPoint(x,z).matrixTransform(m),new DOMPoint(x-.8,z).matrixTransform(m)].map(p=>({x:p.x,y:p.y}));},table);
 await page.mouse.move(dragPoints[0].x,dragPoints[0].y);await page.mouse.down();await page.mouse.move(dragPoints[1].x,dragPoints[1].y,{steps:5});await page.mouse.up();
 const after=await page.evaluate(()=>window.__studio.inspect());const placed=after.items.find(i=>i.id===table.id),mesh=after.positions.find(i=>i.id===table.id);
 expect(placed.x).toBeCloseTo(table.x-.8,1);expect(mesh.position[0]).toBe(placed.x);expect(mesh.position[2]).toBe(placed.z);expect(placed.width).toBe(table.width);expect(placed.depth).toBe(table.depth);
 const collision=await page.evaluate(({old,next})=>{const check=(p)=>{try{window.__walkthrough.place(p.x,p.z,9,8);return true;}catch{return false;}};return {old:check(old),next:check(next)};},{old:table,next:placed});
 expect(collision).toEqual({old:true,next:false});
 await page.locator('#rotate-item').click();expect((await page.evaluate(()=>window.__studio.inspect())).items.find(i=>i.id===table.id).angle).toBeCloseTo(Math.PI/2);
 await page.locator('#allow-overlap').uncheck();
 await page.locator('#item-x').fill('0');await page.locator('#apply-position').click();await expect(page.locator('#studio-status')).toContainText('공간');
 expect((await page.evaluate(()=>window.__studio.inspect())).items.find(i=>i.id===table.id).x).toBe(placed.x);
 await page.locator('#save-layout').click();
 await page.locator('#remove-item').click();expect((await page.evaluate(()=>window.__studio.inspect())).items.find(i=>i.id===table.id).deleted).toBe(true);
 await page.locator('#add-kind').selectOption('coffee-table');await page.locator('#add-item').click();expect((await page.evaluate(()=>window.__studio.inspect())).items.some(i=>i.id.startsWith('added-')&&!i.deleted)).toBe(true);
 await page.locator('#reset-layout').click();await page.locator('#restore-layout').click();
 await page.locator('#save-layout').click();await page.locator('#reset-layout').click();await page.locator('#restore-layout').click();
 expect((await page.evaluate(()=>window.__studio.inspect())).items.find(i=>i.id===table.id).x).toBe(placed.x);
 await page.evaluate(()=>window.__studio.setMode('edit'));
 await page.screenshot({path:testInfo.outputPath('03-live-interior.png')});
 await page.locator('#room-walk').click();await expect.poll(()=>page.evaluate(()=>window.__walkthrough.getState().locked)).toBe(true);
 expect(await page.evaluate(()=>window.__walkthrough.getState().standing)).toBe(true);
 await page.evaluate(()=>document.exitPointerLock());
 await expect.poll(()=>page.evaluate(()=>window.__walkthrough.getState().locked)).toBe(false);
 for(const room of ['primary','bedroom-1','bedroom-2','bathroom-1','primary-bath','dressing']){
   await page.locator('#studio-room').selectOption(room);await page.locator('#room-walk').click();
   await expect.poll(()=>page.evaluate(()=>window.__walkthrough.getState().locked)).toBe(true);
   expect(await page.evaluate(()=>window.__walkthrough.getState().standing)).toBe(true);
   await page.evaluate(()=>document.exitPointerLock());
 await expect.poll(()=>page.evaluate(()=>window.__walkthrough.getState().locked)).toBe(false);
 }
 await page.locator('#studio-room').selectOption('whole');await expect(page.locator('body')).toHaveAttribute('data-studio-mode','overview');
 // A reload now restores the last screen in the address (the dressing-room tour), so reopen this home's plan to check the saved layout.
 await page.goto('/?studio=1&entry=overview&variant=112a-expanded-archisketch&test=1&quality=light');await expect(page.locator('body')).toHaveAttribute('data-studio-mode','overview',{timeout:90000});
 await page.locator('#studio-room').selectOption('living');await page.evaluate(()=>window.__studio.setMode('edit'));await page.locator('#restore-layout').click();
 expect((await page.evaluate(()=>window.__studio.inspect())).items.find(i=>i.id===table.id).x).toBe(placed.x);
 expect(errors).toEqual([]);
});
