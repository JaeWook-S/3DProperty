import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import {mockMap} from './map-fixtures.js';

test('real unit choice separates expansion previews and reuses interior loads',async({page},info)=>{
 test.setTimeout(180000);const report={passed:false,requests:[],errors:[],stages:[]};
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',r=>{if(/\.(glb|hdr)(\?|$)/.test(r.url())&&!/[?&]import\b/.test(r.url()))report.requests.push(r.url());});
 await mockMap(page);
 const modelCount=()=>report.requests.filter(u=>u.includes('/assets/models/')&&/\.glb/.test(u)).length;
 const state=()=>page.evaluate(()=>window.__mapService.state().selection);
 const viewer=()=>page.frames().find(f=>f.url().includes('studio=1')&&!f.url().includes('serviceTour'));
 const waitModel=async key=>{await expect.poll(async()=>viewer()?.evaluate(()=>window.__walkthrough?.getState().variant),{timeout:90000}).toBe(key);await expect.poll(async()=>viewer()?.evaluate(()=>window.__studio?.inspect().serviceSelection.unit)).toBe((await state()).unit);};
 try{
  // 12/6 지도 사이드바의 동, 층, 호 선택이 단지투어 왼쪽 패널로 옮겨졌다. 평형 전환은 스튜디오의 평면 선택(#studio-model)에서 한다.
  // 단지투어는 하늘 HDR(1k)을 쓴다. 3D를 열기 전 확인은 세대 모델(GLB)이 없는지만 본다.
  const glbRequests=()=>report.requests.filter(u=>/\.glb(\?|$)/.test(u));
  const site=page.frameLocator('#site-tour-frame');
  const chooseInSite=async(building,floor,unit)=>{await site.locator('#tour-building').selectOption(building);await site.locator(`#tour-floor-rail [data-floor="${floor}"]`).click();await site.locator('#tour-unit').click();await site.locator(`#tour-unit-list [data-unit="${unit}"]`).click();await expect.poll(async()=>(await state()).unit).toBe(unit);};
  await page.goto('/?test=1&locationId=acro-river-park&building=100&floor=3&serviceView=site');await page.evaluate(()=>window.__mapService.ready);
  await expect(site.locator('body')).toHaveAttribute('data-load-state','ready',{timeout:90000});expect(glbRequests()).toEqual([]);
  await chooseInSite('100','3','305');await expect.poll(async()=>(await state()).unitType).toBe('168.95C');await expect(site.locator('#tour-variant [data-variant]')).toHaveCount(2);
  await site.locator('#tour-plan').click();await expect(page.locator('#service-plan [data-room]')).not.toHaveCount(0);expect(glbRequests()).toEqual([]);report.stages.push({stage:'unit and 2D',heavyRequests:glbRequests().length,selection:await state()});
  await page.locator('#plan-open-3d').click();await waitModel('168c-expanded-archisketch');expect(modelCount()).toBe(1);
  const originalFrame=await page.locator('#service-viewer').getAttribute('src');
  const studioModel=page.frameLocator('#service-viewer').locator('#studio-model');
  await studioModel.selectOption('168c-basic-archisketch');await waitModel('168c-basic-archisketch');expect(modelCount()).toBe(2);
  await studioModel.selectOption('168c-expanded-archisketch');await waitModel('168c-expanded-archisketch');expect(modelCount()).toBe(2);expect(await page.locator('#service-viewer').getAttribute('src')).toBe(originalFrame);
  await page.locator('[data-service-view="site"]').click();await chooseInSite('100','4','405');await site.locator('#tour-interior').click();await waitModel('168c-expanded-archisketch');expect(modelCount()).toBe(2);
  await expect.poll(()=>viewer().evaluate(()=>window.__studio.inspect().layoutScope)).toContain('100:4:405');
  await page.locator('[data-service-view="plan"]').click();await expect(page.locator('#plan-name')).toContainText('405호');await page.locator('#plan-open-3d').click();await waitModel('168c-expanded-archisketch');expect(modelCount()).toBe(2);
  report.stages.push({stage:'same type household and variant reuse',modelRequests:modelCount(),selection:await state()});await page.evaluate(()=>window.__testFontReady);await page.screenshot({path:info.outputPath('unit-405-interior.png')});
  // 101동 701호(79.24E)는 12/6부터 78E 모델로 연결되어 '준비 중' 확인은 뺐다. 지도의 '예시 평면 보기' 버튼도 없어졌다.
  expect(report.errors).toEqual([]);report.passed=true;
 }finally{fs.writeFileSync(info.outputPath('verification.json'),JSON.stringify(report,null,2));}
});

test('site household selection opens the matching 112A plan and interior in the actual service',async({page},info)=>{
 test.setTimeout(150000);const glbs=[],errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/\.glb(\?|$)/.test(r.url())&&!/[?&]import\b/.test(r.url()))glbs.push(r.url());});await mockMap(page);
 await page.goto('/?test=1');await page.evaluate(()=>window.__mapService.ready);await page.locator('#registered-results [data-place-id="acro-river-park"]').click();
 const site=page.frameLocator('#site-tour-frame');await expect(site.locator('body')).toHaveAttribute('data-load-state','ready');
 await site.locator('#tour-building').selectOption('104');await site.locator('#tour-floor-rail [data-floor="16"]').click();await site.locator('#tour-unit').click();await site.locator('#tour-unit-list [data-unit="1604"]').click();await site.locator('#tour-variant [data-variant="112a-basic-archisketch"]').click();
 const chosen=()=>page.evaluate(()=>window.__mapService.state().selection);await expect.poll(async()=>(await chosen()).unit).toBe('1604');await expect.poll(async()=>(await chosen()).sampleVariant).toBe('112a-basic-archisketch');await site.locator('#tour-plan').click();
 await expect(page.locator('#plan-stage')).toBeVisible();await expect(page.locator('#plan-name')).toContainText('104동 1604호');await expect(page.locator('#service-plan [data-room]')).not.toHaveCount(0);expect(glbs).toEqual([]);
 await page.evaluate(()=>window.__testFontReady);await page.screenshot({path:info.outputPath('104-1604-basic-plan.png')});
 await page.locator('#plan-open-3d').click();const interior=page.frameLocator('#service-viewer');await expect(interior.locator('body')).toHaveAttribute('data-load-state','ready',{timeout:90000});await expect(interior.locator('#studio-title')).toContainText('112A 기본형');await expect.poll(()=>page.frames().find(f=>f.url().includes('studio=1')&&!f.url().includes('serviceTour'))?.evaluate(()=>{const x=window.__studio.inspect().serviceSelection;return `${x.building}-${x.unit}`;})).toBe('104-1604');await expect(interior.locator('#studio-model')).toHaveValue('112a-basic-archisketch');
 await expect(page.locator('#map-feedback')).toBeHidden();expect(glbs).toHaveLength(1);expect(glbs[0]).toContain('acro112a-basic.glb');expect(errors).toEqual([]);
 fs.writeFileSync(info.outputPath('verification.json'),JSON.stringify({passed:true,glbs,errors,selection:await page.evaluate(()=>window.__mapService.state().selection),actual_site_to_interior:true},null,2));
});
