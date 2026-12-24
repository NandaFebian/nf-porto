import { expect, test, type Page } from '@playwright/test';

const pages = [
  '/',
  '/projects',
  '/skills',
  '/about',
  '/contact',
  '/projects/work-order-management',
  '/projects/danka-villa',
  '/projects/pantau',
];

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

for (const path of pages) {
  test(`${path} renders without errors or horizontal overflow`, async ({ page }) => {
    const errors = collectErrors(page);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test('header links reach every page', async ({ page, isMobile }) => {
  for (const [name, url] of [
    ['Projects', '/projects'],
    ['Skills', '/skills'],
    ['About', '/about'],
    ['Contact', '/contact'],
  ] as const) {
    await page.goto('/');
    if (isMobile) await page.getByRole('button', { name: 'Toggle Menu' }).click();
    // Fumadocs renders the header inside <main>, so it has no banner role.
    await page.locator('#nd-nav').getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(url);
  }
});

test('project filters sync with the URL and show an empty state', async ({ page }) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'NestJS', exact: true }).click();
  await expect(page).toHaveURL(/\?tag=nestjs$/);
  await expect(page.getByRole('button', { name: 'NestJS', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/projects?tag=nestjs&tag=go');
  await expect(page.getByText('No project matches')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters and show all projects' }).click();
  await expect(page).toHaveURL('/projects');
  await expect(page.locator('article').first()).toBeVisible();
});

test('opening a project from far down the list starts at its title', async ({ page }) => {
  await page.goto('/projects');
  await page.waitForLoadState('networkidle');
  // The click scrolls the last card into view first.
  await page.locator('article a').last().click();
  await expect(page).toHaveURL(/\/projects\/[a-z-]+$/);
  await expect(page.locator('h1')).toBeInViewport();
});

test('contact form validates each field', async ({ page }) => {
  await page.goto('/contact');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.locator('#name-error')).toHaveText('Enter your name.');
  await expect(page.locator('#email-error')).toBeVisible();
  await expect(page.locator('#message-error')).toBeVisible();
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(3);
});

test('project page renders the Mermaid diagram', async ({ page }) => {
  await page.goto('/projects/work-order-management');
  await page.getByText('Drawing diagram…').scrollIntoViewIfNeeded();
  await expect(page.locator('article svg[id^="mermaid-"]')).toBeVisible();
});

test('search finds skills as well as projects', async ({ page }) => {
  const response = await page.request.get('/api/search?query=mongodb');
  const results: { url: string }[] = await response.json();
  expect(results.some((result) => result.url.startsWith('/skills#skill-mongodb'))).toBe(true);
  expect(results.some((result) => result.url.startsWith('/projects/'))).toBe(true);
});

test('Ctrl+K search opens a skill result on /skills', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard shortcut is desktop-only');
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.type('mongo');
  await dialog.getByText('MongoDB', { exact: true }).first().click();
  await expect(page).toHaveURL('/skills#skill-mongodb');
});

test('search button opens and closes the dialog', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page
    .locator('#nd-nav')
    .getByRole('button', { name: /search/i })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page
    .locator('#nd-nav')
    .getByRole('button', { name: /search/i })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test.describe('motion', () => {
  test.beforeEach(async ({ page }) => {
    // Count view transitions so the test can tell an animated navigation from an instant one.
    await page.addInitScript(() => {
      const original = document.startViewTransition?.bind(document);
      (window as unknown as { __vt: number }).__vt = 0;
      if (original) {
        document.startViewTransition = ((arg: Parameters<typeof original>[0]) => {
          (window as unknown as { __vt: number }).__vt += 1;
          return original(arg);
        }) as typeof document.startViewTransition;
      }
    });
  });
  const transitions = (page: Page) => page.evaluate(() => (window as unknown as { __vt: number }).__vt);

  test('navigating to a project runs a view transition', async ({ page }) => {
    await page.goto('/projects');
    await page.waitForLoadState('networkidle');
    await page.locator('article a').first().click();
    await expect(page).toHaveURL('/projects/work-order-management');
    expect(await transitions(page)).toBeGreaterThan(0);
  });

  test('changing a filter runs a view transition', async ({ page }) => {
    await page.goto('/projects');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'NestJS', exact: true }).click();
    await expect(page).toHaveURL(/tag=nestjs/);
    expect(await transitions(page)).toBeGreaterThan(0);
  });

  test('hero name spotlight follows the pointer', async ({ page, isMobile }) => {
    test.skip(isMobile, 'pointer hover');
    await page.goto('/');
    const name = page.getByRole('heading', { level: 1 });
    await name.hover({ position: { x: 40, y: 20 } });
    await expect(name).toHaveAttribute('data-spot', 'on');
    await page.mouse.move(0, 0);
    await expect(name).toHaveAttribute('data-spot', 'off');
  });

  test('hero steps in on load, and not under reduced motion', async ({ page }) => {
    const animation = () =>
      page
        .locator('.hero-step')
        .first()
        .evaluate((el) => getComputedStyle(el).animationName);
    await page.goto('/');
    expect(await animation()).toBe('rise-in');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    expect(await animation()).toBe('none');
  });

  test('reading progress fills as a project page scrolls', async ({ page }) => {
    await page.goto('/projects/work-order-management');
    const width = () => page.locator('.reading-progress').evaluate((el) => el.getBoundingClientRect().width);
    expect(await width()).toBeLessThan(5);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(width).toBeGreaterThan(page.viewportSize()!.width * 0.95);
  });

  test('theme toggle grows the new theme from where it was pressed', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the toggle sits in the collapsed menu on mobile');
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const html = page.locator('html');
    const wasDark = await html.evaluate((el) => el.classList.contains('dark'));
    await page.locator('#nd-nav [data-theme-toggle]').first().click();
    await expect(html).toHaveClass(/theme-switching/);
    expect(await html.evaluate((el) => el.style.getPropertyValue('--vt-x'))).toMatch(/px$/);
    await expect.poll(() => html.evaluate((el) => el.classList.contains('dark'))).toBe(!wasDark);
    await expect(html).not.toHaveClass(/theme-switching/);
  });

  test('diagram draws once it is in view', async ({ page }) => {
    await page.goto('/projects/work-order-management');
    await page.getByText('Drawing diagram…').scrollIntoViewIfNeeded();
    const diagram = page.locator('.diagram-draw');
    await diagram.scrollIntoViewIfNeeded();
    await expect(diagram).toHaveAttribute('data-drawn', 'true');
    expect(await diagram.locator('.flowchart-link').first().getAttribute('pathLength')).toBe('1');
  });

  test('card cover tilts toward the pointer, and not under reduced motion', async ({ page, isMobile }) => {
    test.skip(isMobile, 'pointer hover');
    const tilt = () =>
      page
        .locator('article .transition-transform')
        .first()
        .evaluate((el) => (el as HTMLElement).style.transform);
    await page.goto('/projects');
    await page
      .locator('article')
      .first()
      .hover({ position: { x: 20, y: 20 } });
    await expect.poll(tilt).toContain('rotateX');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/projects');
    await page
      .locator('article')
      .first()
      .hover({ position: { x: 20, y: 20 } });
    await page.waitForTimeout(200);
    expect(await tilt()).toBe('');
  });

  const navBar = (page: Page) =>
    page
      .locator('#nd-nav > *')
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return { bg: s.backgroundColor, border: s.borderBottomColor };
      });
  const clear = 'rgba(0, 0, 0, 0)';

  test('header gains its background and border once the page scrolls', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => navBar(page)).toEqual({ bg: clear, border: clear });
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(async () => (await navBar(page)).bg).not.toBe(clear);
    await expect.poll(async () => (await navBar(page)).border).not.toBe(clear);
  });

  test('open mobile menu keeps the header background at the top', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the menu toggle exists only on mobile');
    await page.goto('/');
    await page.getByRole('button', { name: 'Toggle Menu' }).click();
    await expect.poll(async () => (await navBar(page)).bg).not.toBe(clear);
    await expect.poll(async () => (await navBar(page)).border).not.toBe(clear);
  });

  test('hero text drifts back and dims as it scrolls out', async ({ page }) => {
    await page.goto('/');
    const hero = page.locator('.hero-handoff');
    const state = () =>
      hero.evaluate((el) => ({ opacity: Number(getComputedStyle(el).opacity), top: el.getBoundingClientRect().top }));
    const before = await state();
    expect(before.opacity).toBe(1);
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect.poll(async () => (await state()).opacity).toBeLessThan(1);
    // Slower than the page: it moved up by less than the 300px scrolled.
    expect(before.top - (await state()).top).toBeLessThan(300);
  });

  test('hero buttons never slide over the facts below them', async ({ page, isMobile }) => {
    // From 1024px the facts sit beside the hero, so desktop checks the widest stacked layout.
    if (!isMobile) await page.setViewportSize({ width: 1023, height: 768 });
    await page.goto('/');
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.hero-step')].every((el) =>
        el.getAnimations().every((animation) => animation.playState === 'finished'),
      ),
    );
    const gapAt = (y: number) =>
      page.evaluate(async (y) => {
        window.scrollTo({ top: y, behavior: 'instant' });
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const hero = document.querySelector('.hero-handoff')!;
        const facts = hero.nextElementSibling!.getBoundingClientRect();
        return facts.top - hero.lastElementChild!.getBoundingClientRect().bottom;
      }, y);
    for (let y = 0; y <= 600; y += 100) expect(await gapAt(y), `scrolled ${y}px`).toBeGreaterThan(0);
  });

  test('tabbing back to the hero shows the focused link in full', async ({ page }) => {
    // A short window, like a phone on its side or a laptop zoomed to 200%.
    await page.setViewportSize({ width: 640, height: 360 });
    await page.goto('/');
    await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' });
    const next = page.getByRole('link', { name: /^All \d+ projects$/ });
    const link = page.getByRole('link', { name: 'View CV' });
    for (let y = 280; y <= 430; y += 30) {
      await next.evaluate(async (el, y) => {
        window.scrollTo(0, y);
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        el.focus({ preventScroll: true });
      }, y);
      await page.keyboard.press('Shift+Tab');
      await expect(link).toBeFocused();
      const shown = await link.evaluate(async (el) => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const header = document.querySelector('#nd-nav')!.getBoundingClientRect();
        return {
          clearOfHeader: el.getBoundingClientRect().top >= header.bottom,
          opacity: getComputedStyle(el.closest('.hero-handoff')!).opacity,
        };
      });
      expect(shown, `from ${y}px`).toEqual({ clearOfHeader: true, opacity: '1' });
    }
  });

  test('cover image moves against the scroll inside its frame', async ({ page }) => {
    await page.goto('/projects');
    const layer = page.locator('.cover-parallax').first();
    const offset = () =>
      layer.evaluate((el) => el.getBoundingClientRect().top - el.parentElement!.getBoundingClientRect().top);
    await expect.poll(offset).toBeLessThan(0);
    const first = await offset();
    await page.evaluate(() => window.scrollBy(0, 500));
    // The page scroll, not the frame, drives it: the layer moves by a visible amount.
    await expect.poll(async () => Math.abs((await offset()) - first)).toBeGreaterThan(4);
    // The layer still covers the frame: no edge of the frame shows.
    const covers = await layer.evaluate((el) => {
      const a = el.getBoundingClientRect();
      const b = el.parentElement!.getBoundingClientRect();
      return a.top <= b.top && a.bottom >= b.bottom;
    });
    expect(covers).toBe(true);
  });

  test('cover parallax never crops the text printed on the covers', async ({ page }) => {
    await page.goto('/projects');
    // scripts/generate-covers.mjs keeps text inside the middle 1392x824 of a 1600x1000 cover.
    const smallestGap = () =>
      page.locator('.cover-parallax').evaluateAll((layers) =>
        Math.min(
          ...layers.map((layer) => {
            const box = layer.getBoundingClientRect();
            const frame = layer.parentElement!.getBoundingClientRect();
            const scale = Math.max(box.width / 1600, box.height / 1000);
            const left = box.left + box.width / 2 - (1392 / 2) * scale;
            const middle = box.top + box.height / 2;
            const half = (824 / 2) * scale;
            return Math.min(left - frame.left, middle - half - frame.top, frame.bottom - middle - half);
          }),
        ),
      );
    const bottom = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    for (let step = 0; step <= 4; step++) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), (bottom * step) / 4);
      await expect.poll(smallestGap, { message: `scroll step ${step}`, timeout: 2000 }).toBeGreaterThan(4);
    }
  });

  test('cards in a row reveal left to right', async ({ page, isMobile }) => {
    test.skip(isMobile, 'one column');
    // In every row, a card starts 24px later than the one to its left.
    const order = () =>
      page.locator('.stagger-grid .reveal').evaluateAll((cards) => {
        const lefts = cards.map((card) => Math.round(card.getBoundingClientRect().left));
        const columns = [...new Set(lefts)].sort((a, b) => a - b);
        const starts = cards.map((card) => getComputedStyle(card).animationRangeStart);
        const wrong = starts.filter((start, i) => start !== `entry ${columns.indexOf(lefts[i]) * 24}px`);
        return { columns: columns.length, wrong };
      });
    for (const [width, columns] of [
      [1280, 3],
      [768, 2],
    ] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/projects');
      await expect.poll(order).toEqual({ columns, wrong: [] });
    }
  });

  test('every card is fully shown at the bottom of the page', async ({ page }) => {
    await page.goto('/projects');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect
      .poll(() =>
        page
          .locator('.stagger-grid .reveal')
          .evaluateAll((els) => els.length > 0 && els.every((el) => getComputedStyle(el).opacity === '1')),
      )
      .toBe(true);
  });

  test('section label stays pinned while its list scrolls', async ({ page, isMobile }) => {
    test.skip(isMobile, 'labels stack above their lists on small screens');
    // /skills sections are too short to scroll past their label, and the about page ends before its last section can.
    await page.goto('/about');
    const section = page
      .locator('section.accent-rule')
      .filter({ has: page.getByRole('heading', { name: 'Experience' }) });
    const sectionTop = await section.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await page.evaluate((y) => window.scrollTo(0, y + 120), sectionTop);
    await expect
      .poll(() => section.locator('h2').evaluate((el) => Math.round(el.getBoundingClientRect().top)))
      .toBe(80);
  });

  test('section rule grows to full width as the section is read', async ({ page }) => {
    await page.goto('/about');
    const progress = () =>
      page
        .locator('.accent-rule')
        .last()
        .evaluate((el) => parseFloat(getComputedStyle(el, '::before').width) / el.getBoundingClientRect().width);
    expect(await progress()).toBeLessThan(0.2);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    // The last section's rule completes even at maximum scroll.
    await expect.poll(progress).toBeGreaterThan(0.99);
  });

  test('timeline line draws as it scrolls into view', async ({ page }) => {
    await page.goto('/about');
    const line = page.locator('.timeline-line');
    const drawn = () => line.evaluate((el) => getComputedStyle(el, '::before').scale, undefined, { timeout: 5000 });
    expect(await drawn()).toBe('1 0');
    // While it draws, its lower end is on screen where the reader can see it.
    const tip = await line.evaluate(async (el) => {
      const { top, height } = el.getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + top + height * 0.75 - window.innerHeight, behavior: 'instant' });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const progress = Number(getComputedStyle(el, '::before').scale.split(' ')[1]);
      return { progress, aboveBottom: window.innerHeight - el.getBoundingClientRect().top - height * progress };
    });
    expect(tip.progress).toBeGreaterThan(0);
    expect(tip.progress).toBeLessThan(1);
    expect(tip.aboveBottom).toBeGreaterThan(60);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(drawn).toMatch(/^(none|1)$/);
    // Each year's dot stays centered on the line.
    const offsets = await line.evaluate((el) => {
      const before = getComputedStyle(el, '::before');
      const center = el.getBoundingClientRect().left + parseFloat(before.left) + parseFloat(before.width) / 2;
      return [...el.querySelectorAll('.bg-brand')].map((dot) => {
        const box = dot.getBoundingClientRect();
        return Math.abs(box.left + box.width / 2 - center);
      });
    });
    expect(offsets.length).toBeGreaterThan(0);
    expect(Math.max(...offsets)).toBeLessThan(0.5);
  });

  test('project page summary and facts step in on load', async ({ page }) => {
    await page.goto('/projects/work-order-management');
    const steps = await page
      .locator('.hero-step')
      .evaluateAll((els) => els.map((el) => [el.tagName, getComputedStyle(el).animationName]));
    expect(steps).toEqual([
      ['P', 'rise-in'],
      ['DL', 'rise-in'],
    ]);
    // The title already morphs from its card, so it gets no entrance of its own.
    expect(await page.locator('h1').evaluate((el) => el.closest('.hero-step'))).toBeNull();
  });

  test('scroll and load effects are off and content is shown under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [path, selector, pseudo] of [
      ['/', '.hero-handoff', null],
      ['/', '.stagger-grid .reveal', null],
      ['/projects', '.cover-parallax', null],
      ['/about', '.accent-rule', '::before'],
      ['/about', '.timeline-line', '::before'],
      ['/projects/work-order-management', '.hero-step', null],
    ] as const) {
      await page.goto(path);
      const style = () =>
        page
          .locator(selector)
          .first()
          .evaluate((el, pseudo) => {
            const { animationName, opacity, scale, translate } = getComputedStyle(el, pseudo);
            return { animationName, opacity, scale, translate };
          }, pseudo);
      // Polled because /projects swaps its Suspense fallback for the real grid, detaching the first match.
      await expect.poll(style, { message: `${path} ${selector}` }).toEqual({
        animationName: 'none',
        opacity: '1',
        scale: 'none',
        translate: 'none',
      });
    }
  });

  test('a browser without animation-range shows everything at rest', async ({ page }) => {
    // Renaming the property makes Chromium treat it as unsupported, in declarations and in @supports.
    await page.route(/\.css/, async (route) => {
      const response = await route.fetch();
      const css = (await response.text()).replaceAll('animation-range', 'animation-range-x');
      await route.fulfill({ response, body: css });
    });
    for (const [path, selector] of [
      ['/', '.hero-handoff'],
      ['/projects', '.stagger-grid .reveal'],
    ] as const) {
      await page.goto(path);
      const opacity = () =>
        page
          .locator(selector)
          .first()
          .evaluate((el) => getComputedStyle(el).opacity);
      await expect.poll(opacity, { message: `${path} ${selector}` }).toBe('1');
    }
  });

  test('printing shows everything at rest, wherever the page was scrolled', async ({ page }) => {
    await page.goto('/');
    const faded = () =>
      page
        .locator('.hero-handoff, .reveal')
        .evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== '1').length);
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect.poll(faded).toBeGreaterThan(0);
    await page.emulateMedia({ media: 'print' });
    expect(await faded()).toBe(0);
    // A sticky header would print across the content at the scrolled position.
    const headerTop = await page.locator('#nd-nav').evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    expect(headerTop).toBe(0);
  });

  test('a diagram prints even if it was never scrolled into view', async ({ page }) => {
    await page.goto('/projects/danka-villa');
    // It loads 400px before it is on screen and draws once it is, so 200px away it is loaded and still hidden.
    await page
      .getByText('Drawing diagram…')
      .or(page.locator('.diagram-draw'))
      .first()
      .evaluate((el) => {
        const top = el.getBoundingClientRect().top + window.scrollY - window.innerHeight - 200;
        window.scrollTo({ top, behavior: 'instant' });
      });
    const hidden = () =>
      page
        .locator('.diagram-draw .node')
        .evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== '1').length);
    await expect.poll(hidden).toBeGreaterThan(0);
    await page.emulateMedia({ media: 'print' });
    expect(await hidden()).toBe(0);
  });

  test('section rules and the timeline line stay visible in forced colors', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/about');
    for (const [selector, side] of [
      ['.accent-rule', 'top'],
      ['.timeline-line', 'left'],
    ] as const) {
      const line = await page
        .locator(selector)
        .first()
        .evaluate((el, side) => {
          const style = getComputedStyle(el, '::before');
          const color = style.getPropertyValue(`border-${side}-color`);
          return {
            drawn: parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0,
            blendsIn: color === getComputedStyle(document.body).backgroundColor,
          };
        }, side);
      expect(line, selector).toEqual({ drawn: true, blendsIn: false });
    }
  });
});

test('about page shows the timeline from dated content', async ({ page }) => {
  await page.goto('/about');
  const timeline = page.getByRole('region', { name: 'Timeline' });
  await expect(timeline).toBeVisible();
  await expect(timeline.getByRole('link', { name: 'Work Order Portal API' })).toBeVisible();
  await expect(timeline.getByRole('link', { name: 'Jehem Meadolan' })).toBeVisible();
});

test('CV opens as a preview, grows to full screen, and offers the PDF', async ({ page }) => {
  await page.goto('/about');
  await page.getByRole('link', { name: 'View CV' }).click();
  const dialog = page.getByRole('dialog', { name: /CV/ });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('data-mode', 'preview');
  await expect(dialog.getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', '/cv/nanda-febian-cv.pdf');

  await dialog.getByRole('button', { name: 'Open page 2 in full screen' }).click();
  await expect(dialog).toHaveAttribute('data-mode', 'full');
  await expect
    .poll(() => dialog.evaluate((el) => Math.abs(el.getBoundingClientRect().width - window.innerWidth)))
    .toBeLessThan(2);

  // Escape leaves full screen first, then closes.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveAttribute('data-mode', 'preview');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('every page has a link preview image that LinkedIn and WhatsApp can use', async ({ page, request }) => {
  for (const path of pages) {
    await page.goto(path);
    const meta = (property: string) =>
      page.locator(`meta[property="${property}"]`).first().getAttribute('content', { timeout: 2000 });
    const image = await meta('og:image');
    expect(image, path).toMatch(/^https:\/\/nandafebian\.my\.id\/og\/.+\.png$/);
    expect(await meta('og:url'), path).toMatch(/^https:\/\/nandafebian\.my\.id/);
    expect(await meta('og:image:width')).toBe('1200');
    expect(await meta('og:image:height')).toBe('630');

    // The build points at the production domain; fetch the same path from the local server.
    const response = await request.get(new URL(image!).pathname);
    expect(response.status(), image!).toBe(200);
    expect(response.headers()['content-type']).toBe('image/png');
    const body = await response.body();
    // WhatsApp drops previews above roughly 300 KB.
    expect(body.length).toBeLessThan(300 * 1024);
    // PNG header: width and height are big-endian at bytes 16 and 20.
    expect([body.readUInt32BE(16), body.readUInt32BE(20)]).toEqual([1200, 630]);
  }
});

test('project covers follow the theme', async ({ page }) => {
  const visibleCover = () =>
    page
      .locator('article img')
      .first()
      .evaluate(
        () => [...document.querySelectorAll<HTMLImageElement>('article img')].find((img) => img.checkVisibility())?.src,
      );
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/projects');
  await expect.poll(visibleCover).toContain('cover-dark.png');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/projects');
  await expect.poll(visibleCover).not.toContain('cover-dark.png');
});

test('unknown routes return the 404 page with a way back', async ({ page }) => {
  const response = await page.goto('/does-not-exist');
  expect(response?.status()).toBe(404);
  await page.getByRole('link', { name: 'Go to projects' }).click();
  await expect(page).toHaveURL('/projects');
});
