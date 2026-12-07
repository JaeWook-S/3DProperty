import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONCEPTS} from '../src/concepts/catalog.js';
import {archisketchWebData} from '../src/walkthrough/archisketch-model.js';
import {tourPlanInput} from '../src/house-tours/plan-input.js';
import {compareFit,roomChange} from '../src/house-tours/fit.js';
import {homePlan,readHome,supportsHomeThemes} from '../src/walkthrough/my-home.js';

const definitions=Object.fromEntries(['basic','expanded'].map(variant=>{
  const source=JSON.parse(readFileSync(new URL(`../assets/models/acro-river-park/112a/archisketch-metric-v1/${variant}/model-info.json`,import.meta.url)));
  return [variant,{...archisketchWebData(source),coordinateBased:true}];
}));
test('home identifiers accept metric aliases; 168C 우리 집 takes themes like the 112A plans',()=>{
  assert.equal(homePlan('112a-basic-archisketch'),'basic');
  assert.equal(homePlan('112a-expanded-archisketch'),'expanded');
  assert.equal(homePlan('168c-expanded-archisketch'),'168c-expanded');
  assert.equal(readHome(),'168c-expanded');
  assert.equal(supportsHomeThemes('168c-expanded'),true);
  assert.equal(supportsHomeThemes('168c-basic'),false);
  assert.equal(supportsHomeThemes('expanded'),true);
});
for(const concept of CONCEPTS)test(`${concept.id}: house-tour fitting uses the active metric plans and their real fixed fixtures`,()=>{
  const inputs=Object.fromEntries(Object.entries(definitions).map(([variant,d])=>[variant,tourPlanInput(concept,d)]));
  for(const variant of ['basic','expanded']){
    const fixture=definitions[variant].info.fixtures.find(f=>f.id==='primary-king');
    const kept=inputs[variant].existing.find(i=>i.kind==='king');
    assert.equal(kept.x,(fixture.bounds_m[0]+fixture.bounds_m[2])/2);
    assert.equal(kept.width,fixture.bounds_m[2]-fixture.bounds_m[0]);
    assert.ok(inputs[variant].obstacles.length>0);
  }
  const same=compareFit(concept,inputs.expanded,inputs.expanded);
  assert.equal(same.verdict,'same');
  assert.ok(same.from.placements.length>=5);
  const fit=compareFit(concept,inputs.expanded,inputs.basic);
  assert.ok(fit.to.placements.some(p=>p.kind.startsWith('dining')));
  assert.equal(fit.items.length,same.from.placements.length);
  assert.ok(fit.items.every(item=>Number.isInteger(item.index)));
});

// 168C 우리 집 gets pieces the 112A theme layout does not have (the 안방 bed, 침실 3): the sheet
// lists them as added, and they never count against the verdict.
import {conceptForTour} from '../src/concepts/tour-furniture-spec.js';
const source168c=JSON.parse(readFileSync(new URL('../assets/models/acro-river-park/168c/archisketch-vr-kitchen-v2/expanded/model-info.json',import.meta.url)));
const definition168c={...archisketchWebData(source168c),coordinateBased:true};
test('pieces only 168C gets show up as added and leave the verdict alone',()=>{
  const concept=conceptForTour(CONCEPTS.find(c=>c.id==='newlywed'),'pink-small');
  const fit=compareFit(concept,tourPlanInput(concept,definitions.expanded),tourPlanInput(concept,definition168c));
  const added=fit.items.filter(i=>i.status==='added');
  assert.ok(added.some(i=>i.room==='Bedroom 3'),'침실 3');
  assert.ok(added.some(i=>i.room==='Master bedroom'&&/^[a-z]{2}Bed$/.test(i.kind)),'안방 침대');
  assert.equal(fit.counts.added,added.length);
  assert.ok(added.every(i=>i.from===null&&i.to&&i.reason&&i.short&&i.roomName),'added entries explain themselves');
  assert.equal(fit.changed,fit.counts.replaced+(fit.counts.excluded-fit.blocking));
  assert.equal(fit.blocking,fit.items.filter(i=>i.status==='excluded'&&!i.decor).length);
  assert.ok(fit.rooms.some(r=>r.id==='Bedroom 3'&&r.name==='게스트룸'),'침실 3 group named by the concept');
});

// Across plans (112A → 168C) the coordinates are different frames: no distance in metres, and
// the living and dining sizes compare after the axes swap. 추가 tells the 168C-only pieces apart
// from pieces that had no spot in the 112A base layout.
test('the 168C sheet speaks in rooms, not metres, and explains each added piece',()=>{
  for(const id of ['mountain-white','olive-piano','pink-small']){
    const tour=id,concept=conceptForTour(CONCEPTS.find(c=>c.id===({'mountain-white':'family-lounge','olive-piano':'music-library','pink-small':'newlywed'})[id]),tour);
    const source=tourPlanInput(concept,definitions.expanded),target=tourPlanInput(concept,definition168c);
    const fit=compareFit(concept,source,target);
    for(const i of fit.items)assert.ok(!/\d\.\d\dm 옮겨요|자리만 \d/.test(`${i.reason} ${i.short}`),`${id} ${i.title}: ${i.reason}`);
    // 2026-12-07: 우리 집's living room, dining space, 안방 and 침실 1 are laid out by hand (target.ownZones).
    // A piece both plans have is re-placed there, one only 우리 집 has is added with the reason,
    // and one the hand layout leaves out is not a piece that failed to fit.
    assert.deepEqual([...target.ownZones].sort(),['Bedroom west','Kitchen','Living front','Master bedroom']);
    for(const i of fit.items.filter(i=>i.status==='added'))assert.match(i.reason,/침대가 없어|우리 집에만 있는|크기에 맞춰 더한 가구예요|테마 기본 배치에는 자리가 없었지만/,`${id} ${i.title}`);
    for(const i of fit.items.filter(i=>target.ownZones.includes(i.room))){
      // The same kind of piece in another model (a table for four instead of the round one) is a swap.
      if(i.status==='replaced')assert.notEqual(i.to.kind,i.from.kind,`${id} ${i.title}`);
      if(i.status==='moved')assert.match(i.reason,/크기에 맞춰 자리를 다시 잡았어요/,`${id} ${i.title}`);
      if(i.status==='excluded')assert.ok(i.byDesign&&/새로 구성해서/.test(i.reason),`${id} ${i.title}: ${i.reason}`);
    }
    assert.equal(fit.blocking,0,`${id}: nothing fails to fit in 우리 집`);
    assert.notEqual(fit.verdict,'partial',id);
    const living=fit.rooms.find(r=>r.id==='Living front');
    const [a,b]=[source.rooms.find(r=>r.id==='Living front').bounds_m,target.rooms.find(r=>r.id==='Living front').bounds_m];
    const swapped={bounds_m:[b[1],b[0],b[3],b[2]]};
    assert.equal(living.change,roomChange({bounds_m:a},swapped)?.text??null,`${id}: living size after the swap`);
  }
});
