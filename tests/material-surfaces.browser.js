import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
// Finish editing moved from the retired material dock (#material-toggle, removed in 41f86f4) to
// 인테리어 → 마감 (#mode-interior, src/interior/interior-studio.js). These tests drive that panel.
const variants=['112a-basic-archisketch','112a-expanded-archisketch','168c-basic-archisketch','168c-expanded-archisketch'];
const ROOM='bedroom-2';
const CATEGORY={wp:'벽지',pa:'페인트, 미장',tl:'타일',fl:'바닥재'};
const frames=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const applied=page=>page.evaluate(()=>window.__interior.quantities().finishes);
const design=page=>page.evaluate(()=>window.__interior.quantities().finishes.map(q=>({key:q.key,finish:q.finishId,rotation:window.__interior.assignment(q.key).rotation??0})));
const savedLayout=page=>page.evaluate(()=>JSON.parse(localStorage.getItem(window.__studio.inspect().storageKey)));
const ready=async page=>{
  await expect(page.locator('body')).toHaveAttribute('data-load-state','ready',{timeout:120000});
  await page.waitForFunction(()=>window.__interior&&window.__walkthrough&&window.__studio);
  // Baked lighting refreshes the finish overlays when it lands; let it settle before comparing pixels.
  await expect.poll(()=>page.evaluate(()=>!['idle','loading'].includes(window.__walkthrough.getState().bakedLighting?.status)),{timeout:60000}).toBe(true);
};
async function openFinish(page,act='click'){
  await page.locator('#mode-interior')[act]();
  await expect(page.locator('body')).toHaveAttribute('data-studio-mode','interior');
  await page.locator('#interior-panel [data-tab="finish"]')[act]();
  await expect(page.locator('body')).toHaveAttribute('data-interior-tab','finish');
  await page.locator('#ix-room').selectOption(ROOM);
  await page.locator('#ix-viewbar [data-view="inside"]')[act]();
  await expect(page.locator('body')).toHaveAttribute('data-interior-view','inside');
  await frames(page);
}
async function capture(page,info,name){
  await page.mouse.move(5,5);await frames(page);
  return page.locator('#viewport canvas').screenshot({path:info.outputPath(name+'.png'),style:'#ix-viewbar,#ix-tooltip,#ix-paint-chip,#walk-themes,#walk-minimap,#three-label,#common-area-start,#common-area-badge,#back-plan,#toast{visibility:hidden!important}'});
}
// The hover readout is the studio's own face pick; the selection itself is a real click on that point.
async function chooseVisible(page,mouse,kind){
  const box=await page.locator('#viewport canvas').boundingBox(),tip=page.locator('#ix-tooltip');
  const pattern=/^(.+?) ((?:위쪽|아래쪽|왼쪽|오른쪽|사선) 벽(?: \d+)?|바닥) ([\d.]+m²)$/;
  for(const fy of [.45,.3,.6,.2,.75,.9])for(const fx of [.5,.3,.7,.15,.85]){
    const x=box.x+box.width*fx,y=box.y+box.height*fy;
    await mouse.move(x,y);await frames(page);
    const match=pattern.exec(await tip.evaluate(el=>el.hidden?'':el.textContent));
    if(!match||(match[2]==='바닥')!==(kind==='floor'))continue;
    const [,roomName,label,area]=match;
    await mouse.click(x,y);
    await expect(page.locator(`#interior-panel [data-scope="${kind==='floor'?'floor':'face'}"]`)).toHaveAttribute('aria-checked','true');
    await expect(page.locator('#ix-target-label')).toHaveText(`${label} ${area}`);
    return {x,y,roomName,label,area};
  }
  throw new Error(`no visible ${kind} surface`);
}
async function applyCard(page,id,{act='click',wait=true}={}){
  await page.locator('[data-pane="finish"] .ix-cats button',{hasText:CATEGORY[id.split('-')[0]]})[act]();
  const card=page.locator(`#ix-grid [data-finish="${id}"]`);await card.scrollIntoViewIfNeeded();await card[act]();
  await expect(card).toHaveAttribute('aria-selected','true');
  if(wait){await page.evaluate(async id=>{await window.__interior.ready(id);},id);await frames(page);}
}
async function resetFinish(page,act='click'){const button=page.locator('#ix-reset-finish');await button.scrollIntoViewIfNeeded();await button[act]();await expect.poll(async()=>(await applied(page)).length).toBe(0);await frames(page);}
async function sourceSnapshot(page){return page.evaluate(()=>{
  const root=window.__surfaceMaterials.getActive().model,meshes=[],materials=new Map();
  const hash=array=>{let h=2166136261;const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);for(const b of bytes)h=Math.imul(h^b,16777619);return (h>>>0).toString(16)};
  const maps=['map','normalMap','roughnessMap','metalnessMap','aoMap'];
  root.traverse(o=>{if(!o.isMesh||o.userData.surfaceOverride)return;
    meshes.push({id:o.userData.object_id??o.name,visible:o.visible,batched:o.userData.renderBatched??false,geometry:[o.geometry.index&&hash(o.geometry.index.array),...Object.entries(o.geometry.attributes).map(([n,a])=>[n,hash(a.array??a.data.array)])],matrix:o.matrix.toArray()});
    for(const m of [].concat(o.material)){if(materials.has(m.uuid))continue;materials.set(m.uuid,{id:m.uuid,color:m.color?.toArray(),roughness:m.roughness,metalness:m.metalness,normalScale:m.normalScale?.toArray(),ao:m.aoMapIntensity,maps:maps.map(k=>{const t=m[k];return [k,t?{uuid:t.uuid,channel:t.channel,flipY:t.flipY,colorSpace:t.colorSpace,repeat:t.repeat.toArray(),offset:t.offset.toArray(),rotation:t.rotation,matrix:t.matrix.toArray(),matrixAutoUpdate:t.matrixAutoUpdate}:null]})});}
  });return {meshes,materials:[...materials.values()]};
});}
const overlayMaterials=page=>page.evaluate(()=>{const found=[];window.__surfaceMaterials.getActive().model.traverse(o=>{if(o.isMesh&&o.userData.interiorOverlay&&o.userData.faceKey&&o.parent?.name==='Interior finishes'){const m=o.material;found.push({face:o.userData.faceKey,finish:m.userData.interiorFinish,roughness:m.roughness,metalness:m.metalness,normalScale:m.normalScale.toArray(),ormShared:m.roughnessMap===m.aoMap,metalnessMap:Boolean(m.metalnessMap),mapColorSpace:m.map?.colorSpace,normalColorSpace:m.normalMap?.colorSpace});}});return found;});
const imageRequest=url=>/\.(png|jpe?g|webp|ktx2|avif)(?:\?|$)/i.test(url);

for(const variant of variants)test(`${variant}: real face click, wall/floor isolation, original pixels and explicit save`,async({page},info)=>{
  test.setTimeout(300000);const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  // The studio's exterior photos have local fallbacks; keep this test on the local server.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  await page.goto(`/?studio=1&entry=overview&variant=${variant}&test=1&quality=light`);await ready(page);await openFinish(page);
  const source=await sourceSnapshot(page),beforeState=await page.evaluate(()=>window.__walkthrough.getState());
  // Finish textures are synthesized on demand (src/interior/finish-materials.js), never downloaded.
  expect((await page.evaluate(()=>window.__interior.library())).cached).toEqual([]);const imagesBefore=requests.filter(imageRequest).length;
  const wall=await chooseVisible(page,page.mouse,'wall');
  const before=await capture(page,info,'wall-original');
  await applyCard(page,'pa-greige');const wallFinish=await applied(page);
  expect(wallFinish).toHaveLength(1);expect(wallFinish[0]).toMatchObject({surface:'wall',roomId:ROOM,roomName:wall.roomName,label:wall.label,finishId:'pa-greige'});expect(wallFinish[0].area).toBeGreaterThanOrEqual(.8);
  expect(await sourceSnapshot(page)).toEqual(source);
  const maps=await overlayMaterials(page);expect(maps).toHaveLength(1);
  expect(maps.every(m=>m.face===wallFinish[0].key&&m.finish==='pa-greige'&&m.roughness===1&&m.metalness===0&&m.ormShared&&!m.metalnessMap&&m.normalScale.join()==='1,1'&&m.mapColorSpace==='srgb'&&m.normalColorSpace==='')).toBe(true);
  const after=await capture(page,info,'wall-after');expect(after.equals(before)).toBe(false);
  const afterState=await page.evaluate(()=>window.__walkthrough.getState());expect(afterState.batching).toEqual(beforeState.batching);expect(afterState.doors).toEqual(beforeState.doors);
  await resetFinish(page);const restored=await capture(page,info,'wall-restored');expect(restored.equals(before),'restored canvas pixels').toBe(true);
  const floor=await chooseVisible(page,page.mouse,'floor');await applyCard(page,'tl-porcelain-warm');
  const floorFinish=await applied(page);expect(floorFinish).toHaveLength(1);expect(floorFinish[0]).toMatchObject({key:`f|${ROOM}`,surface:'floor',roomName:floor.roomName,finishId:'tl-porcelain-warm'});
  expect(await sourceSnapshot(page)).toEqual(source);
  await page.locator('#ix-save').click();const saved=await savedLayout(page);expect(saved.revision).toBe(3);expect(saved.interior.finishes.items).toEqual([{key:`f|${ROOM}`,finish:'tl-porcelain-warm',rotation:0}]);
  await page.screenshot({path:info.outputPath('floor-interior-panel.png')});
  const current=await page.evaluate(()=>window.__walkthrough.getState());
  expect(requests.filter(imageRequest)).toHaveLength(imagesBefore);
  await resetFinish(page);
  // The saved design is what the unit opens with after a reload.
  await page.reload();await ready(page);await expect.poll(()=>design(page)).toEqual(saved.interior.finishes.items);
  if(variant==='168c-expanded-archisketch'){
    // A 168C theme lays its own room finishes and gives the faces back when it is cleared.
    expect(await page.evaluate(()=>window.__concepts.apply('family-lounge','walnut-navy'))).toBe(true);await expect(page.locator('body')).toHaveAttribute('data-finish-state','ready',{timeout:60000});
    await expect.poll(()=>page.evaluate(key=>window.__interior.assignment(key)?.finishId,`f|${ROOM}`)).toBe('fl-walnut');
    await page.evaluate(()=>window.__concepts.clear());await expect(page.locator('body')).toHaveAttribute('data-finish-state','ready');
    await expect.poll(()=>design(page)).toEqual(saved.interior.finishes.items);
    // Legacy revision-1 layouts carry no interior design, so the unit opens without manual finishes.
    await page.evaluate(()=>{const key=window.__studio.inspect().storageKey,d=JSON.parse(localStorage.getItem(key));delete d.interior;d.revision=1;localStorage.setItem(key,JSON.stringify(d));});
    await page.reload();await ready(page);await openFinish(page);expect(await applied(page)).toHaveLength(0);
  }
  expect(errors).toEqual([]);
  await fs.writeFile(info.outputPath('verification.json'),JSON.stringify({variant,wall,floor,wallFinish,floorFinish,originalPixelsEqual:true,sourceBuffersMaterialsUnchanged:true,batchingUnchanged:true,maps,saved:saved.interior,finishTextureDownloads:0,beforeCalls:beforeState.renderStats.calls,wallCalls:afterState.renderStats.calls,floorCalls:current.renderStats.calls,errors},null,2));
});

test('same-model households, late textures, variant cache and saved restore after reload',async({page},info)=>{
  // Vite's `?import&url` requests for house-tour furniture are module-graph URL strings, not GLB downloads.
  test.setTimeout(300000);const errors=[],glbs=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{const u=new URL(r.url());if(u.pathname.endsWith('.glb')&&!u.searchParams.has('import'))glbs.push(r.url())});
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  const query='/?studio=1&entry=overview&variant=168c-expanded-archisketch&sampleVariant=168c-expanded-archisketch&locationId=acro-river-park&building=100&floor=3&unit=305&test=1&quality=light';
  await page.route('**/surface-test-host',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><style>body{margin:0}iframe{width:100vw;height:100vh;border:0}</style><iframe src="${query}"></iframe>`}));
  await page.goto('/surface-test-host');let frame=await (await page.locator('iframe').elementHandle()).contentFrame();await ready(frame);await openFinish(frame);await chooseVisible(frame,page.mouse,'floor');
  const send=async(unit,floor,variant='168c-expanded-archisketch')=>{await page.evaluate(({unit,floor,variant})=>document.querySelector('iframe').contentWindow.postMessage({type:'cortex:selection',selection:{locationId:'acro-river-park',building:'100',floor,unit,sampleVariant:variant}},location.origin),{unit,floor,variant});await expect.poll(()=>frame.evaluate(()=>window.__studio.inspect().serviceSelection.unit)).toBe(unit);await expect.poll(()=>frame.evaluate(()=>window.__walkthrough.getState().variant)).toBe(variant);await ready(frame);await frames(frame);};
  // A finish commits at once (no pending state); its texture may still be synthesizing when the household changes.
  await applyCard(frame,'pa-micro',{wait:false});expect(await applied(frame)).toHaveLength(1);
  await send('405',4);expect(await applied(frame)).toHaveLength(0);
  await frame.evaluate(async()=>{await window.__interior.ready('pa-micro');});await frames(frame);expect(await applied(frame)).toHaveLength(0);expect((await frame.evaluate(()=>window.__interior.inspect())).finishes.overlays).toBe(0);
  // Each household keeps its own design for the session.
  await send('305',3);expect(await applied(frame)).toHaveLength(1);
  await openFinish(frame);await frame.locator('#ix-save').click();const saved=(await savedLayout(frame)).interior.finishes.items;expect(saved).toEqual([{key:`f|${ROOM}`,finish:'pa-micro',rotation:0}]);
  await send('405',4);expect(await applied(frame)).toHaveLength(0);await send('305',3);expect(await design(frame)).toEqual(saved);expect(glbs).toHaveLength(1);
  await send('305',3,'168c-basic-archisketch');expect(await applied(frame)).toHaveLength(0);await send('305',3);expect(await design(frame)).toEqual(saved);expect(glbs).toHaveLength(2);expect(await frame.evaluate(()=>window.__walkthrough.getState().visibleVariants)).toBe(1);
  // After a reload the saved design opens with the household, before the interior tab is opened.
  await page.reload();frame=await (await page.locator('iframe').elementHandle()).contentFrame();await ready(frame);await expect.poll(()=>design(frame)).toEqual(saved);expect(errors).toEqual([]);
  await page.screenshot({path:info.outputPath('saved-household-restored.png')});await fs.writeFile(info.outputPath('verification.json'),JSON.stringify({lateTextureStayedInItsHousehold:true,households:['100/3/305','100/4/405'],variantCacheGlbsBeforeReload:2,saved,errors},null,2));
});

test('390px touch cards, explicit original, keyboard focus and door action separated from finish mode',async({browser},info)=>{
  test.setTimeout(300000);const context=await browser.newContext({viewport:{width:390,height:1040},hasTouch:true,isMobile:true}),page=await context.newPage(),errors=[];
  try{
    page.on('pageerror',e=>errors.push(e.message));await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
    await page.goto('/?studio=1&entry=overview&variant=168c-expanded-archisketch&test=1&quality=light');await ready(page);await openFinish(page,'tap');
    const target=await chooseVisible(page,page.mouse,'wall');await applyCard(page,'wp-silk-greige',{act:'tap'});expect(await applied(page)).toHaveLength(1);
    const rect=await page.locator('#interior-panel').boundingBox();expect(rect.x).toBeGreaterThanOrEqual(0);expect(rect.x+rect.width).toBeLessThanOrEqual(390);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
    await applyCard(page,'pa-greige',{act:'tap'});const changed=await applied(page);expect(changed).toHaveLength(1);expect(changed[0]).toMatchObject({label:target.label,finishId:'pa-greige'});
    await page.screenshot({path:info.outputPath('mobile-material-cards.png')});await resetFinish(page,'tap');
    // In 인테리어 a canvas tap on a door is a finish pick (refused for the door leaf), never a door action.
    const doors=await page.evaluate(()=>window.__walkthrough.getState().doors);let blocked=null;
    for(const view of ['inside','dollhouse']){
      await page.locator(`#ix-viewbar [data-view="${view}"]`).tap();await frames(page);
      const candidates=await page.evaluate(()=>{const {camera,renderer,getActive}=window.__surfaceMaterials,r=renderer.domElement.getBoundingClientRect(),V=camera.position.constructor;
        return getActive().definition.info.openings.filter(o=>o.kind==='door').map(o=>{const p=new V(o.center_m[0],1,o.center_m[1]).project(camera);return {id:o.id,x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2,ok:p.z<1&&Math.abs(p.x)<.9&&Math.abs(p.y)<.9};}).filter(c=>c.ok);});
      for(const c of candidates){
        await page.evaluate(()=>{document.getElementById('ix-status').textContent='';});await page.touchscreen.tap(c.x,c.y);await frames(page);
        if((await page.locator('#ix-status').textContent()).includes('문짝')){blocked={view,...c};break;}
      }
      if(blocked)break;
    }
    expect(blocked,'a door leaf visible in 인테리어').toBeTruthy();expect(await page.evaluate(()=>window.__walkthrough.getState().doors)).toEqual(doors);expect(await applied(page)).toHaveLength(0);
    // ← 이전 화면 steps back through the interior's screens by keyboard: 마감 → 구조 → the unit overview.
    const back=page.locator('#back-from-interior');
    await back.focus();await page.keyboard.press('Enter');await expect(page.locator('body')).toHaveAttribute('data-interior-tab','structure');
    await back.focus();await page.keyboard.press('Enter');await expect(page.locator('body')).toHaveAttribute('data-studio-mode','overview');
    await page.locator('#studio-room').selectOption(ROOM);await page.locator('#room-walk').tap();await expect(page.locator('body')).toHaveAttribute('data-studio-mode','tour');
    await page.evaluate(()=>document.getElementById('pause').click());await page.waitForFunction(()=>!document.body.classList.contains('walking'));
    // Position the unchanged body at a valid side of a source doorway. Camera
    // setup is test-only; the door action below is an actual canvas tap.
    const door=await page.evaluate(()=>{const api=window.__surfaceMaterials,a=api.getActive();for(const o of a.definition.info.openings.filter(o=>o.kind==='door'))for(const sign of[-1,1])for(const dist of[.8,1,1.3]){const[x,z]=o.center_m,px=x+(o.axis==='z'?sign*dist:0),pz=z+(o.axis==='x'?sign*dist:0);try{window.__walkthrough.place(px,pz,x,z);const s=window.__walkthrough.getState();window.__walkthrough.look(s.yaw,0);const id=window.__walkthrough.pickDoor();if(id){const r=api.renderer.domElement.getBoundingClientRect();return{id,x:r.left+r.width/2,y:r.top+r.height/2};}}catch{}}return null;});expect(door).toBeTruthy();
    await page.touchscreen.tap(door.x,door.y);await expect.poll(()=>page.evaluate(id=>window.__walkthrough.getState().doors.find(d=>d.id===id).target,door.id)).toBe(1);expect(errors).toEqual([]);
    await fs.writeFile(info.outputPath('verification.json'),JSON.stringify({width:390,target,blocked,door,canvasTapDuringFinishEditDidNotOpenDoor:true,canvasTapInTourOpenedDoor:true,errors},null,2));
  }finally{await context.close();}
});
