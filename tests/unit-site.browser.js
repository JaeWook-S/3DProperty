import {test,expect} from '@playwright/test';

async function host(page, query='') {
  const errors=[],glbs=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/\.glb(?:\?|$)/.test(request.url()))glbs.push(request.url());});
  await page.route('**/__unit_site_test_host',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html><head><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style></head><body><script>window.messages=[];addEventListener('message',e=>window.messages.push(e.data));</script><iframe id="site" src="/?serviceTour=1&test=1&locationId=acro-river-park&${query}"></iframe></body></html>`}));
  await page.goto('/__unit_site_test_host');
  const frame=page.frameLocator('#site');
  await expect(frame.locator('body')).toHaveAttribute('data-load-state','ready');
  const state=()=>frame.locator('body').evaluate(()=>window.__siteTour.state());
  const send=selection=>page.evaluate(selection=>document.querySelector('#site').contentWindow.postMessage({type:'cortex:selection',selection},location.origin),selection);
  return {frame,state,send,errors,glbs};
}

test('site selection exposes real households, guarded variants and consistent parent messages',async({page},testInfo)=>{
  const {frame,state,send,errors,glbs}=await host(page,'building=100&floor=3');
  await expect(frame.locator('#tour-interior')).toBeDisabled();
  // The area picker lists the floor's households (12/6); the chosen one shows its type and areas.
  await expect(frame.locator('#tour-unit-list [role=option]')).toHaveCount(5);
  await frame.locator('#tour-unit').click();await frame.locator('#tour-unit-list [data-unit="305"]').click();
  await expect(frame.locator('#tour-unit')).toContainText('168.95C');
  await expect(frame.locator('#tour-unit')).toContainText('129.96');
  await expect(frame.locator('#tour-unit-note')).toBeHidden();
  await expect(frame.locator('#tour-variant button')).toHaveCount(2);
  await frame.locator('#tour-variant [data-variant="168c-basic-archisketch"]').click();
  await frame.locator('#tour-interior').click();
  await expect.poll(()=>page.evaluate(()=>window.messages.filter(m=>m.type==='cortex:open-interior').at(-1)?.selection)).toMatchObject({building:'100',floor:3,unit:'305',unitType:'168.95C',sampleVariant:'168c-basic-archisketch'});
  await frame.locator('#tour-floor-rail [data-floor="4"]').click();
  await expect(frame.locator('#tour-unit-list [aria-selected="true"]')).toHaveCount(0);
  await expect(frame.locator('#tour-interior')).toBeDisabled();
  await expect.poll(async()=>(await state()).selection.unitType).toBe('unknown');
  // The wide complex view is the parent's to open, at the building and floor chosen here.
  await expect(frame.locator('#tour-complex')).toBeVisible();await frame.locator('#tour-complex').click();
  await expect.poll(()=>page.evaluate(()=>window.messages.filter(m=>m.type==='cortex:open-complex').at(-1))).toMatchObject({building:'100',floor:4});
  await send({locationId:'acro-river-park',building:'101',floor:3,unit:'305',unitType:'168C',sampleVariant:'168c-expanded-archisketch'});
  await expect(frame.locator('#tour-unit-list [data-unit="305"]')).toHaveAttribute('aria-selected','true');
  await expect(frame.locator('#tour-unit')).toContainText('110.66G');
  // The catalog type wins over the sent 168C; its own structure models replace the unrelated 168C variant.
  await expect(frame.locator('#tour-variant')).toBeVisible();await expect(frame.locator('#tour-variant [aria-pressed="true"]')).toHaveAttribute('data-variant','110g-expanded-catalog');
  await expect.poll(async()=>(await state()).selection.unitType).toBe('110.66G');
  // 12/7: duplex households have plans now (S9). 106동 803호 (225.87B) shows form tabs and its plan opens without a "준비 중" notice.
  await send({locationId:'acro-river-park',building:'106',floor:8,unit:'803'});
  await expect(frame.locator('#tour-unit')).toContainText('225.87B');await expect(frame.locator('#tour-variant')).toBeVisible();
  await expect(frame.locator('#tour-interior')).toBeEnabled();await frame.locator('#tour-interior').click();await expect(frame.locator('#tour-notice')).toBeHidden();
  await expect.poll(()=>page.evaluate(()=>window.messages.filter(m=>m.type==='cortex:open-interior'&&m.selection.building==='106'&&m.selection.unit==='803').length)).toBe(1);
  await send({locationId:'acro-river-park',building:'100',floor:3,unit:'305',sampleVariant:'112a-basic-archisketch'});
  await expect(frame.locator('#tour-variant [aria-pressed="true"]')).toHaveAttribute('data-variant','168c-basic-archisketch');
  await expect(frame.locator('#tour-interior')).toBeEnabled();
  await frame.locator('body').screenshot({path:testInfo.outputPath('100-305-supported.png')});
  await send({locationId:'acro-river-park',building:'100',floor:4,unit:'305',unitType:'168C'});
  await expect(frame.locator('#tour-unit-list [aria-selected="true"]')).toHaveCount(0);
  await expect(frame.locator('#tour-interior')).toBeDisabled();
  await frame.locator('#tour-building').selectOption('104');
  await expect(frame.locator('#tour-floor-value')).toHaveText('미선택');
  await frame.locator('#tour-floor-rail [data-floor="33"]').click();
  await expect(frame.locator('#tour-unit')).toBeDisabled();
  await expect(frame.locator('#floor-units-empty')).toContainText('이 층에 등록된 세대가 없습니다');
  expect(glbs).toEqual([]);expect(errors).toEqual([]);
});

test('catalog floors above the OSM shell remain selectable on a narrow screen',async({page},testInfo)=>{
  await page.setViewportSize({width:390,height:844});
  const {frame,state,errors,glbs}=await host(page,'building=111&floor=22&unit=2201&sampleVariant=168c-expanded-archisketch');
  await expect(frame.locator('#tour-floor-rail button').first()).toHaveAttribute('data-floor','22');
  await expect(frame.locator('#tour-floor-value')).toHaveText('22층');
  await expect(frame.locator('#tour-unit-list [data-unit="2201"]')).toHaveAttribute('aria-selected','true');
  await expect(frame.locator('#tour-unit')).toContainText('271.16B');
  await expect(frame.locator('#tour-unit-note')).toContainText('준비 중');
  await expect(frame.locator('#tour-interior')).toBeEnabled();
  expect(await state()).toMatchObject({selectableMaxFloor:22,osmMaxFloor:21,selection:{building:'111',floor:22,unit:'2201',unitType:'271.16B'}});
  expect(await frame.locator('body').evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  // Keyboard: ArrowDown opens the list on the chosen household, Escape closes it back on the picker.
  await frame.locator('#tour-unit').focus();await page.keyboard.press('ArrowDown');
  await expect(frame.locator('#tour-unit-list [data-unit="2201"]')).toBeFocused();await page.keyboard.press('Escape');await expect(frame.locator('#tour-unit-list')).toBeHidden();await expect(frame.locator('#tour-unit')).toBeFocused();
  await expect(frame.locator('#tour-interior')).toBeEnabled();
  await frame.locator('body').screenshot({path:testInfo.outputPath('111-22-mobile.png')});
  expect(glbs).toEqual([]);expect(errors).toEqual([]);
});
