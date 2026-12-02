import {test, expect} from '@playwright/test';

async function stubMapTiles(page) {
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
  }));
}

test('back and forward restore search results, household, room and embedded viewer on a phone', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await stubMapTiles(page);
  // Use real frame navigations and messages while keeping this history test independent of WebGL.
  await page.route(url => url.port === '5173' && url.searchParams.has('embedded'), route => route.fulfill({
    contentType:'text/html; charset=utf-8', body:`<button id="unit-plan">1604호 평면</button>
    <script>
      const origin = new URL(document.referrer).origin;
      document.querySelector('button').onclick = () => parent.postMessage({type:'cortex:open-plan',
        selection:{locationId:'acro-river-park',building:'104',floor:16,unit:'1604'}},origin);
      parent.postMessage({type:'cortex:viewer-ready'},origin);
    </script>`,
  }));
  await page.goto('/?serviceView=map');
  const back = page.getByRole('button',{name:'뒤로 가기',exact:true});
  const input = page.locator('#place-query');
  await input.fill('아크로리버파크');
  await page.locator('#place-search button').click();
  await page.getByRole('button',{name:'아크로리버파크',exact:true}).click();
  await page.frameLocator('#site-tour-frame').locator('#unit-plan').click();
  await expect(page.locator('#plan-name')).toContainText('104동 1604호');
  const room = page.locator('#plan-room-select');
  await expect(room.locator('option').nth(1)).toBeAttached();
  const roomId = await room.locator('option').nth(1).getAttribute('value');
  await room.selectOption(roomId);
  await page.locator('#plan-open-3d').click();
  await expect(page.locator('#service-viewer')).toHaveAttribute('aria-busy','false');

  await back.click();
  await expect(room).toBeVisible();
  await expect(room).toHaveValue(roomId);
  await page.goBack();
  await expect(page.locator('#site-stage')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('unit')).toBe('1604');
  await back.click();
  await expect(input).toBeVisible();
  await expect(input).toHaveValue('아크로리버파크');
  await expect(page.locator('.place-card')).toHaveText('아크로리버파크');
  await back.click();
  await expect(input).toHaveValue('');
  await expect(page.locator('.place-card')).toHaveCount(0);

  await page.goForward();
  await expect(input).toHaveValue('아크로리버파크');
  await page.reload();
  await expect(page.locator('.place-card')).toHaveCount(1);
  await page.goForward();
  await expect(page.locator('#site-stage')).toBeVisible();
  await page.goForward();
  await expect(room).toHaveValue(roomId);
});

test('back from a direct plan link opens the site and the map', async ({page}) => {
  await stubMapTiles(page);
  await page.goto('/?serviceView=plan&locationId=acro-river-park&building=104&floor=16&unit=1604');
  await expect(page.locator('#plan-stage')).toBeVisible();
  const back = page.locator('#service-back');
  await back.click();
  await expect(page.locator('#site-stage')).toBeVisible();
  await back.click();
  await expect(page.locator('#map-stage')).toBeVisible();
});

for (const [screen, query, selector] of [
  ['우리 집','studio=1&home=mine','#plan-pane'],
  ['집들이','studio=1&tours=all','#tours-page'],
]) {
  test(`the first search screen returns to the originating ${screen} page`, async ({page}) => {
    await stubMapTiles(page);
    await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
    await page.route('https://images.unsplash.com/**', route => route.abort());
    await page.goto(`http://127.0.0.1:5173/?${query}&quality=light`, {waitUntil:'domcontentloaded'});
    await expect(page.locator(selector)).toBeVisible({timeout:90000});
    await page.locator('#nav-complex').click();
    await expect(page.locator('#place-query')).toBeVisible();
    await page.locator('#service-back').click();
    await expect(page.locator(selector)).toBeVisible({timeout:90000});
    expect(new URL(page.url()).searchParams.get(screen === '우리 집' ? 'home' : 'tours')).toBe(screen === '우리 집' ? 'mine' : 'all');
  });
}

test('parent back unwinds the indoor frame before leaving a direct 3D link', async ({page}) => {
  await stubMapTiles(page);
  await page.route(url => url.port === '5173' && url.searchParams.has('embedded'), route => route.fulfill({
    contentType:'text/html; charset=utf-8', body:`<button>인테리어</button><script>
      const origin = new URL(document.referrer).origin;
      function update() {
        const editing = Boolean(history.state?.editing);
        document.querySelector('button').textContent = editing ? '편집 중' : '인테리어';
        parent.postMessage({type:'cortex:viewer-history',canGoBack:editing},origin);
      }
      document.querySelector('button').onclick = () => {history.pushState({editing:true},'');update();};
      window.onpopstate = update;
      parent.postMessage({type:'cortex:viewer-ready'},origin);
    </script>`,
  }));
  await page.goto('/?serviceView=3d&locationId=acro-river-park&building=104&floor=16&unit=1604');
  const tool = page.frameLocator('#service-viewer').getByRole('button');
  await tool.click();
  await expect(tool).toHaveText('편집 중');
  await page.locator('#service-back').click();
  await expect(tool).toHaveText('인테리어');
  await expect(page.locator('#viewer-stage')).toBeVisible();
  await page.locator('#service-back').click();
  await expect(page.locator('#plan-name')).toContainText('104동 1604호');
});
