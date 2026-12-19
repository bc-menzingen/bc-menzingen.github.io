// Expects a build with the dummy values from .env.example, see CONTRIBUTING.md.
async (page) => {
  const base = 'http://127.0.0.1:4321';
  const assert = (value, message) => { if (!value) throw new Error(message); };
  const foreign = [];
  const errors = [];
  page.on('request', (request) => { if (!request.url().startsWith(base) && !request.url().startsWith('data:')) foreign.push(request.url()); });
  page.on('websocket', (socket) => foreign.push(socket.url()));
  page.on('pageerror', (error) => errors.push(error.message));
  const routes = ['', 'ueber-uns/', 'vorstand/', 'kontakt/', 'impressum/', 'news/', 'gv-2019/', '29-mai-2018-halle-geschlossen-ersatzprogramm/', '404.html', 'shuttle-reset/'];

  for (const width of [320, 390, 768, 800, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      const at = `/${route} at ${width}px`;
      await page.goto(`${base}/${route}`);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow on ${at}`);
      if (route === 'shuttle-reset/') {
        assert(await page.locator('#shuttle-reset input').isDisabled(), 'The reset form needs a shared board');
        assert(await page.locator('#shuttle-reset button').isDisabled(), 'Reset must be disabled without the Worker');
      }
      for (const image of await page.locator('img:not(.court-background)').all()) {
        await image.scrollIntoViewIfNeeded();
        await page.waitForFunction((element) => element.complete && element.naturalWidth > 0, await image.elementHandle());
      }
      const toggle = page.getByRole('button', { name: 'Menü' });
      const kontakt = page.locator('#menu').getByRole('link', { name: 'Kontakt' });
      if (width < 800) {
        assert(!(await kontakt.isVisible()), `Menu must start closed on ${at}`);
        await toggle.click();
        assert(await kontakt.isVisible(), `Menu must open on ${at}`);
        await toggle.click();
        assert(!(await kontakt.isVisible()), `Menu must close on ${at}`);
      } else {
        assert(!(await toggle.isVisible()) && await kontakt.isVisible(), `Menu must be visible on ${at}`);
      }
    }
  }

  // The submenu opens by mouse and by keyboard.
  await page.goto(base);
  const submenu = page.locator('#menu ul');
  const opacity = () => submenu.evaluate((element) => getComputedStyle(element).opacity);
  if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) {
    assert(await opacity() === '0', 'Submenu must start closed');
    await page.locator('#menu').getByRole('link', { name: 'Über uns' }).focus();
    assert(await opacity() === '1', 'Submenu must open by keyboard');
  }

  // Captcha
  const dialog = page.locator('#contact-captcha');
  const confirm = dialog.getByRole('button', { name: 'Ich bin kein Roboter' });
  const emailLink = page.locator('.contact-links a').first();
  const revealed = page.locator('a[href="mailto:test@example.com"]');
  const details = page.locator('a[href^="mailto:"], a[href^="tel:"]');
  let slowest = 0;
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/kontakt/`);
    assert(await details.count() === 0, 'Details must be hidden at first');
    await emailLink.click();
    assert(await confirm.evaluate((button) => button === document.activeElement), 'Dialog must focus the confirmation');
    const box = await dialog.boundingBox();
    assert(box.x >= 0 && box.x + box.width <= width, `Dialog overflows at ${width}px`);
    const start = Date.now();
    await confirm.click();
    await dialog.waitFor({ state: 'hidden' });
    slowest = Math.max(slowest, Date.now() - start);
    assert(await revealed.count() === 1, 'Email missing');
    assert(await page.locator('a[href="tel:+00000000000"]').count() === 1, 'Phone missing');
    assert(await emailLink.evaluate((link) => link === document.activeElement), 'Focus must return to the link');
  }
  for (const close of ['Escape', 'button']) {
    await page.goto(`${base}/kontakt/`);
    await emailLink.click();
    await confirm.click();
    if (close === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Schliessen' }).click();
    await page.waitForTimeout(slowest + 1000);
    assert(await details.count() === 0, `Cancelled captcha must reveal nothing (${close})`);
  }
  await page.goto(`${base}/kontakt/`);
  const sealed = await dialog.getAttribute('data-contact');
  await dialog.evaluate((element) => { element.dataset.contact = 'broken'; });
  await emailLink.click();
  await confirm.click();
  await dialog.getByText('Die Prüfung hat leider nicht funktioniert').waitFor();
  assert(await details.count() === 0, 'Failed captcha must reveal nothing');
  await dialog.evaluate((element, value) => { element.dataset.contact = value; }, sealed);
  await confirm.click();
  await dialog.waitFor({ state: 'hidden' });
  assert(await revealed.count() === 1, 'Retry must work');

  const result = (badminton) => {
    assert(!foreign.length, `Third-party requests: ${foreign.join(', ')}`);
    assert(!errors.length, `Browser errors: ${errors.join(', ')}`);
    return { pages: 'passed', captcha: 'passed', badminton, thirdPartyRequests: 0, slowestMs: slowest };
  };

  // Use a build without a live game endpoint. One drag through two birds counts once.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  await page.evaluate(() => {
    sessionStorage.removeItem('badminton-v1');
    localStorage.removeItem('badminton-player-v1');
    localStorage.removeItem('badminton-band-v1');
    localStorage.removeItem('badminton-off');
  });
  await page.reload();
  if (await page.locator('#badminton').count() === 0) {
    await page.mouse.click(120, 410);
    assert(await page.evaluate(() => !sessionStorage.getItem('badminton-v1') && !localStorage.getItem('badminton-player-v1') && !localStorage.getItem('badminton-band-v1')), 'Disabled games must leave storage untouched');
    return result('disabled');
  }
  const choice = page.locator('#allow-drops');
  const birds = page.locator('#shuttles svg');
  const racket = page.locator('#take-racket');
  assert(await choice.count() === 0, 'Only the privacy notice should show the drop preference');
  await page.locator('.site-info a').click();
  assert(await page.locator('#badminton').count() === 0, 'The privacy notice must be game-free');
  await choice.uncheck();
  await page.goto(base);
  await page.waitForFunction(() => !document.querySelector('#badminton').hidden);
  await page.mouse.click(120, 410);
  if (await racket.isVisible()) {
    await racket.click();
    await page.mouse.click(190, 410);
    await racket.click();
  }
  assert(await birds.count() === 0, 'Opting out must prevent new shuttles');
  assert(await page.evaluate(() => !sessionStorage.getItem('badminton-v1') && !localStorage.getItem('badminton-band-v1')), 'Opting out must stop drops and color selection');
  await page.locator('.site-info a').click();
  assert(!(await choice.isChecked()), 'The drop preference must persist');
  await choice.check();
  await page.goto(base);
  await page.waitForFunction(() => !document.querySelector('#badminton').hidden);
  await page.locator('h1').click();
  await birds.waitFor();
  await page.locator('.site-info a').click();
  assert(await birds.count() === 0, 'Existing shuttles must stay off the privacy notice');
  await choice.uncheck();
  await page.goto(base);
  await birds.waitFor();
  await page.locator('h1').click();
  assert(await birds.count() === 1, 'Changing the preference must preserve existing shuttles');
  await page.locator('.site-info a').click();
  await choice.check();
  await page.evaluate(() => sessionStorage.removeItem('badminton-v1'));
  await page.goto(base);
  const robot = page.locator('#play-computer');
  await page.waitForFunction(() => !document.querySelector('#badminton').hidden);
  if (await racket.isHidden()) {
    await page.mouse.click(120, 410);
    const bands = () => page.locator('#shuttles svg').evaluateAll((birds) => birds.map((bird) => bird.style.getPropertyValue('--shuttle-band')));
    const [color] = await bands();
    assert(color && color === await page.evaluate(() => localStorage.getItem('badminton-band-v1')), 'The band must use the browser color');
    await page.reload();
    await page.locator('#shuttles svg').waitFor();
    await page.mouse.click(190, 410);
    const colors = await bands();
    assert(colors.length === 2 && colors.every((band) => band === color), 'Old and new shuttles must retain the same band after reload');
    assert(await page.locator('#badminton button:visible').count() === 0, 'Shuttle clicks must not expose game controls');
    assert(await page.evaluate(() => !localStorage.getItem('badminton-player-v1')), 'Shuttle clicks must not create a player');
    return result('shuttle-clicks');
  }
  const swipe = async (y) => {
    await page.mouse.move(50, y);
    await page.mouse.down();
    await page.mouse.move(270, y, { steps: 4 });
    await page.mouse.up();
  };
  await page.mouse.click(120, 410);
  await page.mouse.click(190, 410);
  await page.reload();
  await racket.click();
  await swipe(540);
  assert(await page.locator('.swing-count .hit').count() === 0, 'A missed swing must not count');
  await swipe(410);
  assert(await page.locator('.swing-count .hit').count() === 1, 'A swing through two shuttles must count once');
  const flying = () => birds.evaluateAll((all) => all.map((bird) => bird.getAnimations().length));
  assert((await flying()).join() === '1,0', 'A swing must only hit the first shuttle in its path');
  await page.waitForFunction(() => [...document.querySelectorAll('#shuttles svg')].every((bird) => !bird.getAnimations().length));
  // A slow drag leaves the other shuttle on the floor, a fifth of the page lower.
  await page.mouse.move(150, 410);
  await page.mouse.down();
  for (let x = 155; x <= 215; x += 5) {
    await page.mouse.move(x, 410);
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
  assert(await page.locator('.swing-count .hit').count() === 2, 'A soft hit must count');
  await page.waitForFunction(() => [...document.querySelectorAll('#shuttles svg')].every((bird) => !bird.getAnimations().length));
  const lying = await birds.last().evaluate((bird) => parseFloat(bird.style.top) / 100 * innerHeight);
  assert(Math.abs(lying - 410 - 844 * 0.2) < 10, 'A soft hit must land on the floor');
  // A linked image must allow a swipe without following the link or starting native drag.
  const logo = await page.locator('.logo img').boundingBox();
  const logoY = logo.y + logo.height / 2;
  await page.locator('.logo img').click();
  await racket.click();
  await swipe(logoY);
  assert(await page.locator('.swing-count .hit').count() === 3, 'Swiping the linked logo must count');
  assert(await racket.getAttribute('aria-pressed') === 'true', 'Swiping the logo must not navigate');
  for (let i = 4; i <= 10; i++) {
    await page.mouse.click(160, 410);
    await swipe(410);
    assert(await robot.isVisible() === (i === 10), 'Unlock on the tenth successful swing');
  }
  await robot.click();
  assert(await page.locator('#court').isVisible(), 'Computer match must open');
  const background = page.locator('#court .court-background');
  await background.evaluate((image) => image.decode());
  const scenery = await background.boundingBox();
  const arena = await page.locator('#court .arena').boundingBox();
  assert(scenery && arena && ['x', 'y', 'width', 'height'].every((key) =>
    Math.abs(scenery[key] - arena[key]) < 1
  ), 'The Menzingen hills must cover the court background');
  const linesVisible = await page.locator('#court-lines').evaluate((lines) => {
    const box = lines.getBBox();
    const view = lines.ownerSVGElement.viewBox.baseVal;
    const painted = (x) => lines.isPointInFill(new DOMPoint(x, 490));
    return box.x > view.x && box.x + box.width < view.x + view.width &&
      box.y > view.y && box.y + box.height < view.y + view.height &&
      !painted(58.9) && painted(59.1) && painted(940.9) && !painted(941.1);
  });
  assert(linesVisible, 'Both back lines must be visible and painted inside the scoring boundary');
  const playerName = await page.locator('#my-name').textContent();
  assert(playerName && playerName !== 'Du', 'A player must have a generated name');
  const opponent = await page.locator('#challenger').textContent();
  const botElo = await page.locator('#their-elo').textContent();
  assert(opponent && /^\d+ Elo$/.test(botElo), 'Training must show a named opponent with Elo');
  const readDraw = async () => {
    const text = await page.locator('#court .rating').textContent();
    const [, low, high, style] = text.match(/^Training · (\d+)–(\d+) Elo · (.+)$/);
    const elo = parseInt(await page.locator('#their-elo').textContent(), 10);
    assert(elo >= Number(low) && elo <= Number(high), 'Opponent must be inside the displayed range');
    return { min: Number(low), max: Number(high), style };
  };
  const first = await readDraw();
  await page.keyboard.press('Escape');
  await page.locator('#court').waitFor({ state: 'hidden' });
  await page.reload();
  await racket.click();
  await page.locator('#show-ranking').click();
  assert(await page.locator('#ranking h2').textContent() === playerName, 'A reload must retain the player name');
  assert((await page.locator('.training-rating').textContent()).includes('1000 Elo'), 'An unfinished match must not affect Elo');
  assert((await page.locator('.training-range').textContent()).includes(`${first.min}–${first.max}`), 'Profile and court must agree on the draw range');
  await page.locator('#ranking summary').click();
  assert(await page.locator('#ranking details li').count() > 15, 'The trophy must list the expanded training ladder');
  const selected = await page.locator('#ranking [aria-current="step"]').textContent();
  assert(selected.includes(opponent) && selected.endsWith(botElo.split(' ')[0]), 'A reload must retain the current opponent and rating');
  await page.waitForFunction(() => {
    const row = document.querySelector('#ranking .in-range[aria-current="step"]');
    const list = row.parentElement.getBoundingClientRect();
    const draw = row.getBoundingClientRect();
    return draw.top >= list.top && draw.bottom <= list.bottom;
  });
  await page.keyboard.press('Escape');

  // Let five serves land, then verify that the rematch uses the new draw.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  await robot.click();
  assert(await page.locator('#challenger').textContent() === opponent, 'An unfinished game must keep its draw');
  await page.clock.runFor(20000);
  assert(await page.locator('#their-score').textContent() === '5', 'Five missed serves must end the match');
  await page.locator('#court .again').click();
  const second = await readDraw();
  assert(second.min < first.min && second.max < first.max, 'A loss must lower the draw range');
  assert(second.style !== first.style, 'The next opponent must play a different style');
  assert(parseInt(await page.locator('#my-elo').textContent(), 10) < 1000, 'A loss must cost Elo');

  return result('passed');
}
