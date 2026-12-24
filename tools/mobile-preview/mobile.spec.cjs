const {test,expect} = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const output = '/tmp/2gether-mobile-preview';
test('phone-sized report overview and detail use sample data', async ({page}) => {
 await page.route('**/*', route => /^http:\/\/127\.0\.0\.1:4173\//.test(route.request().url()) ? route.continue() : route.abort());
 const response=await page.goto('/tools/mobile-preview/fixture.html');
 expect(response.headers()['x-2gether-preview']).toBe('sample');
 await expect(page.getByRole('link',{name:/Blood pressure/})).toBeVisible();
 await expect(page.getByRole('link',{name:/Oxygen saturation/})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 fs.mkdirSync(output,{recursive:true});
 await page.screenshot({path:path.join(output,'reports-overview.png')});
 await page.getByRole('link',{name:/Blood pressure/}).click();
 await expect(page.getByRole('heading',{name:'Blood pressure',exact:true})).toBeVisible();
 await expect(page.getByRole('group',{name:'Report period'})).toBeVisible();
 await expect(page.getByLabel('Reading position')).toBeVisible();
 await expect(page.locator('.report-detail-current .report-card-value')).toContainText('122/78');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:path.join(output,'blood-pressure-detail.png')});
 await page.getByRole('link',{name:'Back to care reports'}).click();
 await page.getByRole('link',{name:/Oxygen saturation/}).click();
 await expect(page.getByRole('heading',{name:'Oxygen saturation',exact:true})).toBeVisible();
 await expect(page.getByLabel('Reading position')).toHaveCount(0);
});

test('report graphs show calendar axes and inspect actual readings', async ({page}) => {
 await page.route('**/*', route => /^http:\/\/127\.0\.0\.1:4173\//.test(route.request().url()) ? route.continue() : route.abort());
 await page.goto('/tools/mobile-preview/fixture.html?report=pulse');
 await page.getByRole('button',{name:'Today',exact:true}).click();
 let chart=page.locator('[data-report-chart]').first(), svg=chart.locator('[data-chart-svg]');
 await chart.scrollIntoViewIfNeeded();
 expect(await chart.locator('.report-chart-x-label').count()).toBe(7);
 await expect(chart.locator('.report-chart-x-label').first()).toContainText(/12\s*AM/i);
 expect(await chart.locator('svg > g').count()).toBeGreaterThanOrEqual(4);
 const box=await svg.boundingBox();
 await page.mouse.move(box.x+box.width*.25,box.y+box.height*.5);
 await page.mouse.down();await page.mouse.move(box.x+box.width*.85,box.y+box.height*.5,{steps:8});await page.mouse.up();
 await expect(chart.locator('[data-chart-tooltip]')).toContainText('72 bpm');
 await expect(chart.locator('[data-chart-tooltip]')).toContainText('Sample caregiver');
 await expect(svg).toHaveAttribute('aria-valuetext',/72 bpm/);
 await svg.focus();await page.keyboard.press('Home');await expect(chart.locator('[data-chart-tooltip]')).toBeVisible();
 await page.getByRole('button',{name:'7 days',exact:true}).click();
 chart=page.locator('[data-report-chart]').first();
 const labels=await chart.locator('.report-chart-x-label').allTextContents();
 const expected=await page.evaluate(()=>{const first=new Date();first.setHours(0,0,0,0);first.setDate(first.getDate()-6);return Array.from({length:7},(_,i)=>{const d=new Date(first);d.setDate(d.getDate()+i);return d.toLocaleDateString([],{weekday:'short'})})});
 expect(labels).toEqual(expected);
 await chart.scrollIntoViewIfNeeded();svg=chart.locator('[data-chart-svg]');
 await svg.focus();await page.keyboard.press('Home');await expect(chart.locator('[data-chart-tooltip]')).toContainText('76 bpm');
 await page.keyboard.press('End');await expect(chart.locator('[data-chart-tooltip]')).toContainText('72 bpm');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,'pulse-graph.png')});
});

test('blood pressure, converted units and daily counts remain truthful', async ({page}) => {
 await page.goto('/tools/mobile-preview/fixture.html?report=blood-pressure');
 let chart=page.locator('[data-report-chart]').first();await chart.locator('[data-chart-svg]').focus();await page.keyboard.press('End');
 await expect(chart.locator('[data-chart-tooltip]')).toContainText('122/78 mmHg · lying');
 await page.goto('/tools/mobile-preview/fixture.html?report=weight');
 chart=page.locator('[data-report-chart]').first();await chart.locator('[data-chart-svg]').focus();await page.keyboard.press('Home');
 await expect(chart.locator('[data-chart-tooltip]')).toContainText('52 kg (114.64 lb plotted)');
 await page.goto('/tools/mobile-preview/fixture.html?report=nutrition');
 chart=page.locator('[data-report-chart]').first();await chart.locator('[data-chart-svg]').focus();await page.keyboard.press('Home');
 await expect(chart.locator('[data-chart-tooltip]')).toContainText('1 recorded entry');
 await expect(chart.locator('[data-chart-tooltip]')).not.toContainText(/12:00/);
});

test('combined positions stay distinct in blood pressure and pulse reports', async ({page}) => {
 await page.goto('/tools/mobile-preview/fixture.html?report=blood-pressure');
 await page.getByLabel('Reading position').selectOption('all');
 await expect(page.locator('.report-detail-current')).toContainText('All positions');
 const chart=page.locator('[data-report-chart]').first();
 await expect(chart.locator('.report-legend')).toContainText('Lying');
 await expect(chart.locator('.report-legend')).toContainText('Sitting');
 await expect(chart.locator('.report-legend')).toContainText('Standing');
 await chart.locator('[data-chart-svg]').focus();await page.keyboard.press('End');
 await expect(chart.locator('[data-chart-tooltip]')).toContainText('122/78 mmHg · lying');
 await expect(chart.locator('[data-chart-tooltip]')).toContainText('118/76 mmHg · sitting');
 await expect(chart.locator('[data-chart-tooltip]')).toContainText('115/72 mmHg · standing');
 await page.keyboard.press('Home');
 await expect(chart.locator('[data-chart-tooltip]')).not.toContainText('113/70');
 await expect(page.locator('.report-table')).toContainText('Declined');
 await page.getByLabel('Reading position').selectOption('sitting');
 await expect(page.locator('.report-detail-current .report-card-value')).toContainText('118/76');
 await page.goto('/tools/mobile-preview/fixture.html?report=pulse');
 await page.getByLabel('Reading position').selectOption('all');
 const pulse=page.locator('[data-report-chart]').first();await pulse.locator('[data-chart-svg]').focus();await page.keyboard.press('End');
 await expect(pulse.locator('[data-chart-tooltip]')).toContainText('Lying: 72 bpm');
 await expect(pulse.locator('[data-chart-tooltip]')).toContainText('Sitting: 74 bpm');
 await expect(pulse.locator('[data-chart-tooltip]')).toContainText('Standing: 78 bpm');
 await page.keyboard.press('Home');await expect(pulse.locator('[data-chart-tooltip]')).not.toContainText('79 bpm');
 await expect(page.locator('.report-table')).toContainText('Declined');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test('tapping outside dismisses the reading and dragging can select again', async ({page}) => {
 await page.goto('/tools/mobile-preview/fixture.html?report=pulse');
 const chart=page.locator('[data-report-chart]').first(),svg=chart.locator('[data-chart-svg]'),tooltip=chart.locator('[data-chart-tooltip]'),cursor=chart.locator('[data-chart-cursor]');
 await svg.scrollIntoViewIfNeeded();
 const box=await svg.boundingBox();
 await page.touchscreen.tap(box.x+box.width*.75,box.y+box.height*.5);
 await expect(tooltip).toBeVisible();expect(await cursor.evaluate(node=>node.style.display)).toBe('');
 await page.getByRole('heading',{name:'Pulse trend'}).click();
 await expect(tooltip).toBeHidden();expect(await cursor.evaluate(node=>node.style.display)).toBe('none');
 await expect(svg).toHaveAttribute('aria-valuetext','No reading selected');
 await svg.focus();await page.keyboard.press('Home');await expect(tooltip).toBeVisible();
 await page.keyboard.press('Escape');await expect(tooltip).toBeHidden();expect(await cursor.evaluate(node=>node.style.display)).toBe('none');
 await page.touchscreen.tap(box.x+box.width*.75,box.y+box.height*.5);
 await expect(tooltip).toBeVisible();
});

test('phone print fallback preserves report filters without care data in its link', async ({page}) => {
 await page.addInitScript(()=>{window.print=()=>{};Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedReportLink=text}},configurable:true})});
 await page.goto('/tools/mobile-preview/fixture.html?report=blood-pressure');
 await page.getByRole('button',{name:'7 days',exact:true}).click();
 await page.getByLabel('Reading position').selectOption('all');
 await page.getByLabel('More report options').click();
 await page.getByRole('button',{name:'Print or save as PDF'}).click();
 const fallback=page.locator('[data-report-print-fallback]');await expect(fallback).toBeVisible();
 const link=await page.locator('#report-print-link').inputValue(),url=new URL(link);
 expect(url.pathname).toBe('/care-tools.html');expect(url.searchParams.get('report')).toBe('blood-pressure');expect(url.searchParams.get('days')).toBe('7');expect(url.searchParams.get('position')).toBe('all');
 expect(link).not.toContain('122');expect(link).not.toContain('Sample');
 await page.getByRole('button',{name:'Copy link'}).click();await expect(fallback).toContainText('Link copied');expect(await page.evaluate(()=>window.copiedReportLink)).toBe(link);
 await page.getByRole('button',{name:'Close',exact:true}).click();await expect(fallback).toBeHidden();
});

test('normal print event does not show fallback and saved filters are restored', async ({page}) => {
 await page.addInitScript(()=>{window.print=()=>{window.dispatchEvent(new Event('beforeprint'))}});
 await page.goto('/tools/mobile-preview/fixture.html?report=pulse&days=7&position=sitting');
 await expect(page.getByRole('button',{name:'7 days',exact:true})).toHaveAttribute('aria-pressed','true');await expect(page.getByLabel('Reading position')).toHaveValue('sitting');
 await page.getByLabel('More report options').click();await page.getByRole('button',{name:'Print or save as PDF'}).click();
 await page.waitForTimeout(2000);await expect(page.locator('[data-report-print-fallback]')).toBeHidden();
 await page.getByRole('button',{name:'Having trouble printing?'}).click();await expect(page.locator('[data-report-print-fallback]')).toBeVisible();
});

test('nutrition and medication phone headings put options at top right', async ({page}) => {
 for(const kind of ['nutrition','medications']){
  await page.goto('/tools/mobile-preview/care-pages.html?kind='+kind);
  const title=page.getByRole('heading',{name:kind==='nutrition'?'Nutrition':'Medications',exact:true});
  const more=page.getByLabel(kind==='nutrition'?'More nutrition options':'More medication options');
  const log=page.getByRole('button',{name:kind==='nutrition'?'Log nutrition':'Log medication given'});
  await expect(title).toBeVisible();await expect(more).toBeVisible();await expect(log).toBeVisible();await expect(page.getByRole('button',{name:'Record refusal'})).toBeVisible();
  const headingBox=await page.locator('.care-page-heading').boundingBox(),moreBox=await more.boundingBox(),titleBox=await title.boundingBox(),logBox=await log.boundingBox();
  expect(moreBox.x+moreBox.width).toBeGreaterThan(headingBox.x+headingBox.width-3);expect(moreBox.y).toBeLessThan(logBox.y);expect(moreBox.x).toBeGreaterThan(titleBox.x);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await more.click();const add=page.getByRole('button',{name:kind==='nutrition'?'Add nutrition template':'Add medication'});await expect(add).toBeVisible();await add.click();await expect(page.locator('#chosen')).toHaveText(kind==='nutrition'?'nutrition-template':'medication');await expect(add).toBeHidden();
  await more.click();await page.getByRole('heading',{name:kind==='nutrition'?'Nutrition':'Medications',exact:true}).click();await expect(add).toBeHidden();
  await more.focus();await page.keyboard.press('Enter');await expect(add).toBeVisible();await page.keyboard.press('Escape');await expect(add).toBeHidden();await expect(more).toBeFocused();
  fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,kind+'-phone.png')});
 }
});

test('care page headings fit small phones and respect permissions', async ({page}) => {
 await page.setViewportSize({width:320,height:700});await page.goto('/tools/mobile-preview/care-pages.html?kind=medications');
 await expect(page.getByRole('button',{name:'Log medication given'})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.goto('/tools/mobile-preview/care-pages.html?kind=medications&access=no-manage');await expect(page.getByRole('button',{name:'Log medication given'})).toBeVisible();await expect(page.getByLabel('More medication options')).toHaveCount(0);
 await page.goto('/tools/mobile-preview/care-pages.html?kind=nutrition&access=none');await expect(page.getByRole('button',{name:'Log nutrition'})).toHaveCount(0);await expect(page.getByLabel('More nutrition options')).toHaveCount(0);
 await page.setViewportSize({width:1024,height:768});await page.goto('/tools/mobile-preview/care-pages.html?kind=nutrition');await expect(page.getByRole('button',{name:'Log nutrition'})).toBeVisible();await page.getByLabel('More nutrition options').click();await expect(page.getByRole('button',{name:'Add nutrition template'})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});


test('blood pressure graph displays 25 mmHg axis intervals', async ({page}) => {
 await page.goto('/tools/mobile-preview/fixture.html?report=blood-pressure');
 const chart=page.locator('[data-report-chart]').first();
 for(const position of ['lying','all']){
  await page.getByLabel('Reading position').selectOption(position);
  const ticks=(await chart.locator('svg > g > text').allTextContents()).map(Number);
  expect(ticks.length).toBeGreaterThan(1);for(let i=1;i<ticks.length;i++)expect(ticks[i]-ticks[i-1]).toBe(25);
  await chart.locator('[data-chart-svg]').focus();await page.keyboard.press('End');await expect(chart.locator('[data-chart-tooltip]')).toContainText('122/78 mmHg · lying');
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test('phone shows every 25 mmHg label over a zero to 200 range', async ({page}) => {
 await page.goto('/tools/mobile-preview/fixture.html?report=blood-pressure&days=7&axis=wide');
 const chart=page.locator('[data-report-chart]').first(),labels=chart.locator('svg > g > text');
 expect((await labels.allTextContents()).map(Number)).toEqual([0,25,50,75,100,125,150,175,200]);
 for(let i=0;i<9;i++)await expect(labels.nth(i)).toBeVisible();
 await chart.scrollIntoViewIfNeeded();fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,'bp-axis-wide-phone.png')});
});
