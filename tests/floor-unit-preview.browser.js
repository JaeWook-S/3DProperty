import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {mockMap} from '../apps/web/tests/map-fixtures.js';
// Count GLB downloads only. Vite's dev server also answers `x.glb?import&url` module requests that just return the asset URL.
// The side panel lists the floor's households in the area picker (12/6); the chosen one shows its plan and the two actions.

for(const width of [1440,390])test(`floor unit previews, state and on-demand navigation ${width}`,async({page},info)=>{
 test.setTimeout(300000);await page.setViewportSize({width,height:width===390?844:1000});await mockMap(page);
 const report={passed:false,width,renderer:'SwiftShader CPU',glbs:[],api:[],errors:[],examples:[]};
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/\.glb(?:\?(?!import)|$)/.test(r.url()))report.glbs.push(r.url());if(/\/api\//.test(r.url()))report.api.push(r.url());});
 const site=page.frameLocator('#site-tour-frame'), option=unit=>site.locator(`#tour-unit-list [data-unit="${unit}"]`);
 const choose=async(unit,form)=>{await site.locator('#tour-unit').click();await option(unit).click();if(form)await site.locator('#tour-variant button').filter({hasText:form}).click();};
 const planImage=site.locator('#tour-unit-plan .unit-plan-image'),pressedVariant=()=>site.locator('#tour-variant [aria-pressed="true"]');
 const serviceState=()=>page.evaluate(()=>window.__mapService.state().selection);
 const siteFrame=()=>page.frames().find(f=>new URL(f.url()).searchParams.has('serviceTour'));
 const viewer=()=>page.frames().find(f=>f.url().includes('studio=1')&&!f.url().includes('serviceTour'));
 const waitModel=async(key,unit)=>{await expect.poll(()=>viewer()?.evaluate(()=>window.__walkthrough?.getState().variant),{timeout:90000}).toBe(key);await expect.poll(()=>viewer()?.evaluate(()=>window.__studio?.inspect().serviceSelection.unit),{timeout:90000}).toBe(unit);expect(await viewer().evaluate(()=>window.__walkthrough.getState().visibleVariants)).toBe(1);};
 try{
  await page.goto('http://127.0.0.1:5185/?test=1&locationId=acro-river-park&building=105&floor=3&serviceView=site');
  await expect(site.locator('body')).toHaveAttribute('data-load-state','ready',{timeout:90000});
  for(const [building,floor,total,units] of [['105',3,7,['301','302','303','304']],['112',3,6,['301','302','303','304','305','306']],['104',16,6,['1601','1602','1603','1604','1605','1606']],['106',8,6,['801','802','804','805','806']],['100',3,5,['301','302','303','304','305']]]){
   await site.locator('#tour-building').selectOption(building);await site.locator(`#tour-floor-rail [data-floor="${floor}"]`).click();
   await expect(site.locator('#floor-units-count')).toHaveText(`${building}동 ${floor}층 ${total}세대`);
   expect(await site.locator('#tour-unit-list [data-plan-ready="true"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.unit))).toEqual(units);
   // Every household is listed the same way, each with its exclusive and supply area; nothing is chosen yet.
   await expect(site.locator('#tour-unit-list [role=option]')).toHaveCount(total);await expect(site.locator('#tour-unit-list [role=option] .unit-area-sizes')).toHaveCount(total);
   await expect(site.locator('#tour-unit-list [aria-selected="true"]')).toHaveCount(0);await expect(site.locator('#tour-unit-plan')).toBeHidden();await expect(site.locator('#tour-interior')).toBeDisabled();
   await expect(site.locator('#tour-floor-rail .has-preview, #floor-preview-jump, #tour-interior-panel, #tour-interior-badge, [data-floor-model], .floor-unit-card')).toHaveCount(0);
   const state=await siteFrame().evaluate(()=>window.__siteTour.state());expect(state.visibleBuildings).toBe(15);expect(state.cutaway.active).toBe(true);report.examples.push({building,floor,total,ready:units});
  }
  await choose('305','기본형');
  await expect(option('305')).toHaveAttribute('aria-selected','true');await expect(pressedVariant()).toHaveAttribute('data-variant','168c-basic-archisketch');
  await expect(site.locator('#tour-unit')).toContainText('305호');await expect(site.locator('#tour-unit')).toContainText('129.96㎡ 전용 / 168.95㎡ 공급');
  await planImage.scrollIntoViewIfNeeded();await expect.poll(()=>planImage.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);await expect(planImage).toHaveAttribute('alt','168C 기본형 비교 평면 (아키스케치 공개 도면)');
  await page.screenshot({path:info.outputPath('100-305-basic-panel.png')});
  await site.locator('#tour-plan').click();await expect(page.locator('#plan-name')).toContainText('100동 305호');await expect(page.locator('#service-plan [data-room]')).not.toHaveCount(0);expect(report.glbs).toEqual([]);report.beforeInteriorGLB=0;
  await page.locator('[data-service-view="site"]').click();await expect(option('305')).toHaveAttribute('aria-selected','true');
  await site.locator('#tour-cutaway').click();await expect(site.locator('#tour-cutaway')).toHaveAttribute('aria-pressed','false');await site.locator('#tour-cutaway').click();
  if(width===1440){
   await site.locator('#tour-interior').click();await waitModel('168c-basic-archisketch','305');expect(report.glbs).toHaveLength(1);
   const frameSrc=await page.locator('#service-viewer').getAttribute('src');
   await page.locator('[data-service-view="site"]').click();await site.locator('#tour-variant button').filter({hasText:'확장형'}).click();expect(report.glbs).toHaveLength(1);
   await site.locator('#tour-interior').click();await waitModel('168c-expanded-archisketch','305');expect(report.glbs).toHaveLength(2);
   await page.locator('[data-service-view="site"]').click();await site.locator('#tour-floor-rail [data-floor="4"]').click();await expect(site.locator('#tour-unit-list [aria-selected="true"]')).toHaveCount(0);await expect(site.locator('#tour-interior')).toBeDisabled();
   await choose('405','기본형');await site.locator('#tour-interior').click();await waitModel('168c-basic-archisketch','405');expect(report.glbs).toHaveLength(2);expect(await page.locator('#service-viewer').getAttribute('src')).toBe(frameSrc);
   report.sameIframe=true;report.variantCacheFetches=2;
   await page.locator('[data-service-view="site"]').click();
  }
  await site.locator('#tour-building').selectOption('105');await site.locator('#tour-floor-rail [data-floor="3"]').click();
  await choose('302','기본형');await site.locator('#tour-plan').click();await expect(page.locator('#plan-name')).toHaveText('112A 기본형 105동 302호');
  await page.locator('[data-service-view="site"]').click();await choose('303');await expect(pressedVariant()).toHaveAttribute('data-variant','112a-basic-archisketch');
  await choose('301');await planImage.scrollIntoViewIfNeeded();await expect(planImage).toHaveAttribute('src',/\/previews\/acro-types\/112B_basic\.webp$/);await expect.poll(()=>planImage.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  // An unprepared household: the neutral plan drawing, no form tabs, and "준비 중" from both actions.
  await choose('305');await expect(site.locator('#tour-notice')).toHaveText('105동 305호 평면은 준비 중입니다.');await expect(site.locator('#tour-notice')).toBeHidden({timeout:6000});
  await expect(site.locator('#tour-unit-plan .floor-plan-placeholder')).toBeVisible();await expect(site.locator('#tour-variant')).toBeHidden();
  await expect(site.locator('#tour-plan')).toBeEnabled();await site.locator('#tour-plan').click();await expect(site.locator('#tour-notice')).toBeVisible();
  await site.locator('#tour-building').selectOption('109');await site.locator('#tour-floor-rail [data-floor="38"]').click();await expect(option('3801')).toHaveAttribute('data-plan-ready','true');await choose('3801');await expect(planImage).toHaveAttribute('src',/\/previews\/acro-types\/318B-2_(basic|expanded)\.webp$/);
  await site.locator('#tour-building').selectOption('104');await site.locator('#tour-floor-rail [data-floor="32"]').click();await expect(site.locator('#tour-unit-list [data-plan-ready="true"]')).toHaveCount(0);await expect(site.locator('#tour-unit-list [role=option]')).toHaveCount(1);
  await site.locator('#tour-building').selectOption('112');await site.locator('#tour-floor-rail [data-floor="3"]').click();await site.locator('#tour-unit').click();await page.screenshot({path:info.outputPath('112-floor3-all-households.png')});await page.keyboard.press('Escape');await expect(site.locator('#tour-unit-list')).toBeHidden();
  expect(await siteFrame().evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  report.selection=await serviceState();expect(report.selection.renovationState).toBe('unknown');expect(report.errors).toEqual([]);expect(report.api).toEqual([]);report.passed=true;
 }finally{await fs.writeFile(info.outputPath('verification.json'),JSON.stringify(report,null,2));}
});

test('thumbnail failure keeps the actual household and 2D path available',async({page},info)=>{
 await mockMap(page);await page.route('**/previews/acro-types/*.webp',r=>r.fulfill({status:404,body:'test missing preview'}));
 const glbs=[];page.on('request',r=>{if(/\.glb(?:\?(?!import)|$)/.test(r.url()))glbs.push(r.url());});
 await page.goto('http://127.0.0.1:5185/?locationId=acro-river-park&building=104&floor=16&serviceView=site');const site=page.frameLocator('#site-tour-frame');
 await expect(site.locator('body')).toHaveAttribute('data-load-state','ready',{timeout:90000});
 await site.locator('#tour-unit').click();await site.locator('#tour-unit-list [data-unit="1604"]').click();
 await expect(site.locator('#tour-unit-plan .unit-plan-caption')).toHaveText('이미지를 불러오지 못했어요. 2D 평면으로 확인해 주세요.');await expect(site.locator('#tour-unit-plan .floor-plan-placeholder')).toBeVisible();
 await site.locator('#tour-plan').click();await expect(page.locator('#plan-name')).toContainText('104동 1604호');await expect(page.locator('#service-plan [data-room]')).not.toHaveCount(0);expect(glbs).toEqual([]);
 await fs.writeFile(info.outputPath('verification.json'),JSON.stringify({passed:true,expectedPreview404:true,household:'104/16/1604',GLB:0},null,2));
});
