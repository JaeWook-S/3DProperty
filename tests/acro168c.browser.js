import {test,expect} from '@playwright/test';
// Real pointer lock needs a focused browsing context and no native prompt in automated Chrome.
test.use({launchOptions:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--disable-features=KeyboardAndPointerLockPrompt']}});
test.beforeEach(async({page,context})=>{await (await context.newCDPSession(page)).send('Emulation.setFocusEmulationEnabled',{enabled:true});});
const state=page=>page.evaluate(()=>window.__walkthrough.getState());
test('168C finishes, room navigation and return to both 112A models',async({page},info)=>{
 test.setTimeout(180000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // The old 168c-expanded link opens the Archisketch 168C 확장형.
 await page.goto('/?studio=1&entry=complex&building=109&variant=168c-expanded&test=1&quality=light');
 await expect(page.locator('body')).toHaveAttribute('data-studio-mode','complex',{timeout:90000});
 await expect(page.locator('#studio-variant')).toHaveValue('168c-expanded-archisketch');
 await page.locator('#open-unit').click();
 await expect(page.locator('body')).toHaveAttribute('data-studio-mode','overview');
 await expect(page.locator('#studio-model')).toHaveValue('168c-expanded-archisketch');
 // #nav-plan is the fixed 우리 집 link now; the plan's name heads the sidebar.
 await expect(page.locator('#studio-title')).toHaveText('168C 확장형');
 const viewbox=(await page.locator('#layout-plan').getAttribute('viewBox')).split(' ').map(Number);expect(viewbox[2]).toBeGreaterThan(20);
 expect((await state(page)).standing).toBe(true);expect((await state(page)).scale).toEqual([1,1,1]);
 // The Archisketch model has six sliders: both balcony doors, the dressing room, the hall pantry and two storage closets.
 expect((await state(page)).doors.filter(d=>d.type==='sliding')).toHaveLength(6);
 await page.screenshot({path:info.outputPath('168c-overview.png')});
 for(const room of ['living','kitchen','bedroom-1','bedroom-2','bedroom-3','primary','bathroom-1','primary-bath','kitchen-pantry','primary-balcony','living-balcony']){
  await page.locator('#studio-room').selectOption(room);await page.locator('#room-walk').click();
  await expect.poll(async()=>(await state(page)).locked).toBe(true);
  expect((await state(page)).standing,room).toBe(true);
  await expect(page.locator('#minimap-variant')).toHaveText('168C 확장형');
  if(room==='living')await page.screenshot({path:info.outputPath('168c-living.png')});
  await page.evaluate(()=>document.exitPointerLock());
 }
 await page.locator('#studio-room').selectOption('living');await page.evaluate(()=>window.__studio.setMode('edit'));
 // 2026-12-07: the dropdown offers GLB furniture only (no code-built armchair): add another of the model's coffee tables.
 const tables=async()=>(await page.evaluate(()=>window.__studio.inspect())).items.filter(i=>!i.deleted&&i.kind==='coffee-table').length,before=await tables();
 await page.locator('#add-kind').selectOption('coffee-table');await page.locator('#add-item').click();
 await expect.poll(tables).toBe(before+1);
 await page.locator('#save-layout').click();
 await page.locator('#studio-model').selectOption('112a-basic-archisketch');
 await expect.poll(async()=>(await state(page)).variant,{timeout:90000}).toBe('112a-basic-archisketch');
 expect((await state(page)).standing).toBe(true);
 await expect(page.locator('#studio-room option[value="bedroom-2"]')).toHaveCount(1);
 await page.locator('#studio-model').selectOption('112a-expanded-archisketch');
 await expect.poll(async()=>(await state(page)).variant,{timeout:90000}).toBe('112a-expanded-archisketch');expect((await state(page)).standing).toBe(true);
 await page.locator('#studio-model').selectOption('168c-expanded-archisketch');await expect.poll(async()=>(await state(page)).variant).toBe('168c-expanded-archisketch');
 await page.locator('#studio-room').selectOption('living');await expect(page.locator('body')).toHaveAttribute('data-studio-mode','edit');await page.locator('#restore-layout').click();
 await expect.poll(tables).toBe(before+1);
 expect((await state(page)).visibleVariants).toBe(1);expect(errors).toEqual([]);
});

test('168C pantry hinge and both balcony sliders open real collision gaps',async({page})=>{
 test.setTimeout(240000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?studio=0&variant=168c-expanded&test=1&quality=light');
 await expect(page.locator('body')).toHaveAttribute('data-load-state','ready',{timeout:90000});
 // The Archisketch 168C doors and their crossing lines: tools/blender/specs/acro168c-vr-kitchen-v2-circulation.json (expanded.door_cases).
 const cases=[
  {id:'archisketch:expanded:kitchen-pantry-door',from:[12.304,10.676],target:[13.054,10.676],delta:[1.48,0],axis:0,limit:13.054,passed:13.474},
  {id:'archisketch:expanded:living-balcony-door',from:[17.122,9.988],target:[17.122,10.738],delta:[0,1.65],axis:2,limit:10.738,passed:11.158},
  {id:'archisketch:expanded:primary-balcony-door',from:[18.569,2.6495],target:[19.319,2.6495],delta:[1.65,0],axis:0,limit:19.319,passed:19.739},
 ];
 for(const c of cases){
  await page.evaluate(c=>window.__walkthrough.place(...c.from,...c.target),c);
  await page.evaluate(c=>window.__walkthrough.move(...c.delta),c);
  expect((await state(page)).position[c.axis],c.id+' blocks walking when closed').toBeLessThan(c.limit);
  await page.evaluate(c=>window.__walkthrough.place(...c.from,...c.target),c);
  expect(await page.evaluate(()=>window.__walkthrough.pickDoor())).toBe(c.id);
  await page.evaluate(()=>window.__walkthrough.interact());
  await expect.poll(async()=>(await state(page)).doors.find(d=>d.id===c.id).progress,{timeout:60000,message:c.id+' opens'}).toBeCloseTo(1,3);
  await page.evaluate(c=>window.__walkthrough.move(...c.delta),c);
  expect((await state(page)).position[c.axis],c.id+' permits walking when open').toBeGreaterThan(c.passed);
  expect((await state(page)).standing).toBe(true);
 }
 expect(errors).toEqual([]);
});

test.describe('168C on a phone',()=>{
 test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 test('touch walking uses 168C room map and body scale',async({page},info)=>{
  await page.goto('/?studio=1&entry=complex&building=109&variant=168c-expanded&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode','complex',{timeout:90000});
  await page.locator('#open-unit').tap();
  await page.locator('#studio-room').selectOption('bedroom-2');await page.locator('#room-walk').tap();
  await expect.poll(async()=>(await state(page)).touchWalking).toBe(true);
  await expect(page.locator('#minimap-room')).toHaveText('침실 2');expect((await state(page)).standing).toBe(true);
  await page.screenshot({path:info.outputPath('168c-mobile.png')});
 });
});
