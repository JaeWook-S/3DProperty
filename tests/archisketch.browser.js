import {test,expect} from '@playwright/test';
// Real pointer lock needs a focused browsing context and no native prompt in automated Chrome.
test.use({launchOptions:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--disable-features=KeyboardAndPointerLockPrompt']}});
test.beforeEach(async({page,context})=>{await (await context.newCDPSession(page)).send('Emulation.setFocusEmulationEnabled',{enabled:true});});
const state = page => page.evaluate(() => window.__walkthrough.getState());
const keys = ['168c-basic-archisketch','168c-expanded-archisketch'];

test('both Archisketch homes: selection, room tour, staging and isolated saved layouts', async ({page}, info) => {
  test.setTimeout(360000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?studio=1&entry=complex&building=109&variant=168c-basic-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode','complex',{timeout:90000});
  await expect(page.locator('#studio-variant option')).toHaveCount(4);
  await page.locator('#open-unit').click();
  for (const key of keys) {
    await page.locator('#studio-model').selectOption(key);
    await expect.poll(async()=>(await state(page)).variant,{timeout:60000}).toBe(key);
    await expect(page.locator('#variant')).toHaveValue(key);
    await expect(page.locator('#studio-variant')).toHaveValue(key);
    expect((await state(page)).scale).toEqual([1,1,1]);
    expect((await state(page)).standing).toBe(true);
    await expect(page.locator('#finish')).toBeEnabled();
    await expect(page.locator('#studio-dimension-note')).toContainText('아키스케치');
    await expect(page.locator('#layout-plan polygon')).not.toHaveCount(0);
    expect(await page.locator('.plan-walls path').count()).toBeGreaterThan(0);
    expect(await page.locator('.plan-fixed').count()).toBeGreaterThan(10);
    expect((await page.evaluate(()=>window.__studio.inspect())).items.find(i=>i.kind==='sofa').width).toBeCloseTo(2.79,3);
    await page.locator('#studio-room').selectOption('whole');
    await page.screenshot({path:info.outputPath(key+'-overview.png')});
    for(const room of ['living','bedroom-1','bedroom-2','bedroom-3','primary','bathroom-1','primary-bath','primary-balcony','living-balcony',key===keys[0]?'bedroom-balcony':'kitchen-pantry']) {
      await page.locator('#studio-room').selectOption(room);
      await page.locator('#room-walk').click();
      await expect.poll(async()=>(await state(page)).locked).toBe(true);
      expect((await state(page)).standing,room).toBe(true);
      await expect(page.locator('#walk-minimap')).toHaveAttribute('data-room',room,{timeout:20000});
      await expect(page.locator('.minimap-walls rect')).toHaveCount(0);
      if(room==='bedroom-2'||room==='living') await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      if(room==='bedroom-2'||room==='living') await page.screenshot({path:info.outputPath(key+'-'+room+'-walk.png')});
      await page.evaluate(()=>document.exitPointerLock());
      await expect.poll(async()=>(await state(page)).locked,{timeout:20000}).toBe(false);
    }
    await page.locator('#studio-room').selectOption('living');
    await page.evaluate(()=>window.__studio.setMode('edit'));
    await page.locator('#add-kind').selectOption('coffee-table');await page.locator('#add-item').click();
    expect((await page.evaluate(()=>window.__studio.inspect())).items.filter(i=>!i.deleted)).toHaveLength(3);
    // 거실 is its own zone now, so a new table lands at z 8.31, level with 168C 확장형's start point (16.07, 8.28): x 18 keeps it off that point.
    await page.locator('#item-x').fill('18');await page.locator('#apply-position').click();
    const placed=await page.evaluate(()=>window.__studio.inspect());
    expect(placed.positions.find(p=>p.id===placed.selection).position[0]).toBe(18);
    await page.locator('#save-layout').click();
    await page.locator('#studio-room').selectOption('whole');
  }
  await page.locator('#studio-model').selectOption(keys[0]);
  await expect.poll(async()=>(await state(page)).variant).toBe(keys[0]);
  await page.locator('#studio-room').selectOption('living');await page.evaluate(()=>window.__studio.setMode('edit'));
  await page.locator('#restore-layout').click();
  expect((await page.evaluate(()=>window.__studio.inspect())).items.filter(i=>!i.deleted)).toHaveLength(3);
  for (const key of ['112a-basic-archisketch','112a-expanded-archisketch','168c-expanded-archisketch']) {
    await page.locator('#studio-model').selectOption(key);
    await expect.poll(async()=>(await state(page)).variant,{timeout:90000}).toBe(key);
    expect((await state(page)).standing).toBe(true);
    await expect(page.locator('#finish')).toBeEnabled();
  }
  expect((await state(page)).visibleVariants).toBe(1);expect(errors).toEqual([]);
});

test('new door leaves open from the saved closed pose in the real viewer',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/?studio=0&variant=168c-expanded-archisketch&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-load-state','ready',{timeout:90000});
  for(const c of [
    {id:'door-05',from:[6.645,5.629],target:[6.645,6.379],delta:[0,1.5],axis:2,edge:6.379},
    {id:'primary-balcony-door',from:[18.569,2.6795],target:[19.319,2.6795],delta:[1.5,0],axis:0,edge:19.319},
  ]) {
    await page.evaluate(c=>window.__walkthrough.place(...c.from,...c.target),c);
    await page.evaluate(c=>window.__walkthrough.move(...c.delta),c);
    expect((await state(page)).position[c.axis]).toBeLessThan(c.edge);
    await page.evaluate(c=>window.__walkthrough.place(...c.from,...c.target),c);
    expect(await page.evaluate(()=>window.__walkthrough.pickDoor())).toBe('archisketch:expanded:'+c.id);
    await page.evaluate(()=>window.__walkthrough.interact());
    await expect.poll(async()=>(await state(page)).doors.find(d=>d.id==='archisketch:expanded:'+c.id).progress,{timeout:30000}).toBeCloseTo(1,3);
    await page.evaluate(c=>window.__walkthrough.move(...c.delta),c);
    expect((await state(page)).position[c.axis]).toBeGreaterThan(c.edge+.65);
  }
});

// The apps/web model cards (variant radios, preview and viewer/studio links) were replaced by the map service in 023817f; their test is gone with them.

test('112A updates existing links, dimensions, room walkthrough and furnished layouts with current source structure',async({page},info)=>{
  test.setTimeout(360000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?studio=1&entry=complex&building=109&variant=basic&test=1&quality=light');
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode','complex',{timeout:90000});
  expect((await state(page)).variant).toBe('112a-basic-archisketch');
  await expect(page.locator('#studio-variant option')).toHaveCount(4);
  await page.locator('#open-unit').click();
  for(const [key,width,depth] of [['112a-basic-archisketch',2.504,2.594],['112a-expanded-archisketch',2.426,3.015]]){
    await page.locator('#studio-model').selectOption(key);
    await expect.poll(async()=>(await state(page)).variant,{timeout:60000}).toBe(key);
    await page.locator('#studio-room').selectOption('bedroom-2');
    await expect(page.locator('#studio-room-dimensions')).toContainText(`방 최대 외곽 범위 ${width.toFixed(3)} m × ${depth.toFixed(3)} m 천장 2.60 m`);
    const size=await page.evaluate(()=>window.__walkthrough.inspectRoom('bedroom-2'));
    expect(size[0]).toBeCloseTo(width,5);expect(size[2]).toBeCloseTo(depth,5);
    await page.locator('#studio-room').selectOption('whole');
    await page.screenshot({path:info.outputPath(key+'-overview.png')});
    for(const room of ['bedroom-1','bedroom-2','primary','bathroom-1','primary-bath','primary-balcony','bedroom-2-balcony','living']){
      await page.locator('#studio-room').selectOption(room);await page.locator('#room-walk').click();
      await expect.poll(async()=>(await state(page)).locked).toBe(true);
      expect((await state(page)).standing,room).toBe(true);
      if(room==='bedroom-2')await page.screenshot({path:info.outputPath(key+'-'+room+'-walk.png')});
      await page.evaluate(()=>document.exitPointerLock());
      await expect.poll(async()=>(await state(page)).locked,{timeout:20000}).toBe(false);
    }
    await page.evaluate(()=>window.__studio.setMode('edit'));
    expect((await page.evaluate(()=>window.__studio.inspect())).items.filter(i=>!i.deleted)).toHaveLength(11);
    await expect(page.locator('#finish')).toBeEnabled();
    expect((await state(page)).visibleVariants).toBe(1);
    await page.locator('#studio-room').selectOption('whole');
  }
  expect(errors).toEqual([]);
});
