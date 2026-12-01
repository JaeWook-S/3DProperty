import { test, expect } from '@playwright/test';
// Exercise the real startup flag, without intercepting source or mocking requests.
// Run while the API is absent (or with VITE_FURNITURE_MEASUREMENT_ENABLED=0).
test('API-offline registration previews in my home and stays off the search viewer', async({page,context})=>{
 test.skip(process.env.CORTEX_EXPECT_API_OFFLINE!=='1','Run with CORTEX_EXPECT_API_OFFLINE=1 against preview-only dev servers.');
 const requests=[];context.on('request',r=>{if(r.url().includes('/api/furniture'))requests.push(r.url());});
 await page.route('https://**/*',route=>route.abort());
 await page.goto('/?furniture=1');await expect(page.getByRole('dialog',{name:'가구 등록'})).toBeVisible({timeout:90000});
 const file={name:'chair.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')};
 await expect(page.locator('#register-furniture')).toContainText('사진 선택');
 await page.locator('#furniture-image-file').setInputFiles(file);
 await expect(page.locator('#furniture-image-status')).toContainText('사진만 미리 볼 수 있어요');
 await expect(page.locator('#submit-furniture')).toBeDisabled();
 await expect(page.locator('#furniture-image-preview')).toBeVisible();
 await page.goto('/?serviceView=3d&locationId=acro-river-park&building=104&floor=16&unit=1604');
 const viewer=page.frameLocator('#service-viewer');
 await expect(viewer.locator('body')).toHaveAttribute('data-studio-mode','overview',{timeout:90000});
 await expect(viewer.locator('#open-furniture-registration')).toBeHidden();
 await viewer.locator('#room-edit').click();
 await expect(viewer.locator('#open-furniture-registration')).toBeHidden();
 expect(requests).toEqual([]);
});
