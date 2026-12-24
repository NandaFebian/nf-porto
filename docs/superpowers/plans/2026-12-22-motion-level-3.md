# Motion Level 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise the site's motion to the MOTION 3 level (parallax, pinning, choreography) with CSS scroll-driven animation only.

**Architecture:** Every effect is a CSS rule in `app/global.css` next to the existing motion rules, hooked to markup by one class or a Tailwind utility. Scroll-linked rules sit inside `@supports (animation-timeline: view())` (or `scroll()`) and `@media (prefers-reduced-motion: no-preference)`, so unsupported browsers and reduced-motion visitors get the final, static state. The only non-CSS change is turning on Fumadocs' own `nav.transparentMode`.

**Tech Stack:** Next.js App Router (SSG), Tailwind CSS v4, Fumadocs UI, Playwright e2e (`e2e/site.spec.ts`).

**Spec:** `docs/superpowers/specs/2026-12-22-motion-level-3-design.md`

## Global Constraints

- No new dependency and no new client component or client JS.
- Each new animation is inside `@media (prefers-reduced-motion: no-preference)`; each scroll-linked one is also inside `@supports (animation-timeline: view())` or `@supports (animation-timeline: scroll())`. Pinning (`position: sticky`) is layout and stays on under reduced motion.
- No loops, no `animation-iteration-count: infinite`.
- Keyframes omit the final state where possible (only `from`), so the resting state is the element's own style.
- Every new CSS block gets a one-line comment stating its purpose, matching the existing comments in `app/global.css`.
- Commit each task by path only (`git commit -m "<msg>" -- <paths>`). The working tree holds uncommitted GitHub-repos work (`lib/github.ts`, `lib/github.test.ts`, `components/github-repos.tsx`, `app/(home)/page.tsx`, `.env.example`) that must not be swept into these commits unless a task names that file. A task that changes `app/(home)/page.tsx` or `components/github-repos.tsx` must first ask whether to commit the GitHub work separately before it.
- No co-author or attribution lines in commit messages.

## How to run tests

The e2e suite runs against the production build and reuses a server already on port 3200.

1. Stop any server on port 3200 that you started.
2. `npm run build`
3. `npx playwright test -g "<test name>" --project=desktop` (add `--project=mobile` where a step says so).

Vitest is broken repo-wide (`TypeError: Cannot read properties of undefined (reading 'config')`), so do not add Vitest tests. All proof is e2e.

## Review Focus

1. **Bottom of the page:** a scroll-linked effect whose range cannot complete at maximum scroll leaves content half-faded or a rule half-grown. Expected: at maximum scroll everything is fully shown. Tests: Task 4 (last cards), Task 6 (last section rule), Task 7 (timeline line).
2. **Mobile menu open at the top of the page:** the transparent header must still get its background and border while the menu is open. Test: Task 1.
3. **Parallax overscan:** a moving cover image must never show the frame's background at its edges, and must not cause horizontal overflow. Test: Task 3, plus the existing per-page overflow test.
4. **Reduced motion:** every new animation computes to `animationName: 'none'` and every element is fully visible. Test: Task 9.
5. **Navigating card to project page:** the shared title morph must not be disturbed by the new entrance on the project page. The title gets no entrance animation (Task 8); the existing view-transition test keeps passing.

---

### Task 1: Header gains background and border on scroll

**Files:**

- Modify: `lib/layout.shared.tsx` (the `nav` object in `baseOptions()`)
- Modify: `app/global.css` (new rule after the `#nd-nav a[data-active='true']` block)
- Test: `e2e/site.spec.ts` (inside `test.describe('motion')`)

**Interfaces:**

- Produces: none used by other tasks.

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- [ ] **Step 2: Run and confirm the first test fails**

Run: `npx playwright test -g "header gains" --project=desktop`
Expected: FAIL, the background is not `rgba(0, 0, 0, 0)` at the top.

- [ ] **Step 3: Implement**

- In `baseOptions()` set `nav.transparentMode: 'top'`. Fumadocs then drops the `bg-fd-background/80` class at the top and restores it on scroll or when the menu is open.
- In `app/global.css`, hide the border whenever that class is absent, and add `border-color` to the bar's transition:

```css
/* Header: transparent over the hero, border and background arrive once content scrolls under it. */
#nd-nav > * {
  transition-property: box-shadow, background-color, border-color, border-radius;
}
#nd-nav > :not(.bg-fd-background\/80) {
  border-bottom-color: transparent;
}
```

The selector depends on Fumadocs' class name; these two tests are what catch a Fumadocs upgrade that renames it.

- [ ] **Step 4: Run both tests on both projects**

Run: `npx playwright test -g "header gains|open mobile menu" --project=desktop --project=mobile`
Expected: PASS (the mobile-menu test is skipped on desktop).

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: fade the header in once the page scrolls" -- lib/layout.shared.tsx app/global.css e2e/site.spec.ts
```

---

### Task 2: Hero hands off as it scrolls out

**Files:**

- Modify: `app/(home)/page.tsx` (the first `<div>` inside the hero `<section>`, the one holding role, name, tagline and actions)
- Modify: `app/global.css` (after the `.hero-step` block)
- Test: `e2e/site.spec.ts`

**Interfaces:**

- Produces: class `hero-handoff`.

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run and confirm it fails**

Run: `npx playwright test -g "hero text drifts" --project=desktop`
Expected: FAIL, no `.hero-handoff` element.

- [ ] **Step 3: Implement**

Add `hero-handoff` to that `<div>`'s `className`. In CSS, inside `@supports (animation-timeline: view())` and the no-preference media query: `animation: hero-handoff linear both; animation-timeline: view(); animation-range: exit 0% exit 100%;` with `@keyframes hero-handoff { to { opacity: 0.35; translate: 0 35%; } }`. The wrapper animates `translate` and its `.hero-step` children animate their own `translate`, so the two compose.

- [ ] **Step 4: Run the test, plus the existing hero test**

Run: `npx playwright test -g "hero" --project=desktop --project=mobile`
Expected: PASS, including `hero steps in on load, and not under reduced motion`.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: hand the hero off as it scrolls out" -- "app/(home)/page.tsx" app/global.css e2e/site.spec.ts
```

---

### Task 3: Cover parallax

**Files:**

- Modify: `components/project-card.tsx` (`ProjectCover`)
- Modify: `app/global.css` (next to `.reveal`)
- Test: `e2e/site.spec.ts`

**Interfaces:**

- Produces: class `cover-parallax` on a wrapper inside the cover frame.

- [ ] **Step 1: Write the failing test**

```ts
test('cover image moves against the scroll inside its frame', async ({ page }) => {
  await page.goto('/projects');
  const layer = page.locator('.cover-parallax').first();
  const offset = () =>
    layer.evaluate((el) => el.getBoundingClientRect().top - el.parentElement!.getBoundingClientRect().top);
  const first = await offset();
  await page.evaluate(() => window.scrollBy(0, 250));
  await expect.poll(offset).not.toBe(first);
  // The layer still covers the frame: no edge of the frame shows.
  const covers = await layer.evaluate((el) => {
    const a = el.getBoundingClientRect();
    const b = el.parentElement!.getBoundingClientRect();
    return a.top <= b.top && a.bottom >= b.bottom;
  });
  expect(covers).toBe(true);
});
```

- [ ] **Step 2: Run and confirm it fails**

Run: `npx playwright test -g "cover image moves" --project=desktop`
Expected: FAIL, no `.cover-parallax` element.

- [ ] **Step 3: Implement**

In the `project.cover` branch of `ProjectCover`, wrap both `<Image>` elements in `<div className="cover-parallax absolute inset-x-0 inset-y-[-8%]">`. `fill` images position against this wrapper, and the frame keeps `overflow-hidden`. Leave the pending-cover branch unchanged. In CSS (both guards): `.cover-parallax { animation: cover-parallax linear both; animation-timeline: view(); animation-range: cover 0% cover 100%; }` with `@keyframes cover-parallax { from { translate: 0 -6%; } to { translate: 0 6%; } }`. 6% of the 116%-tall wrapper is about 7% of the frame, which is under the 8% overscan. The hover `scale` sits on the `<Image>` and still composes.

- [ ] **Step 4: Run the test, plus the tilt, theme-cover and overflow tests**

Run: `npx playwright test -g "cover|renders without errors" --project=desktop --project=mobile`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: parallax project covers" -- components/project-card.tsx app/global.css e2e/site.spec.ts
```

---

### Task 4: Cards reveal left to right

**Files:**

- Modify: `components/project-browser.tsx` (the card grid `<div>` at the `grid gap-x-8 gap-y-12` line)
- Modify: `app/(home)/page.tsx` (the `rest` grid `<div>`)
- Modify: `app/global.css` (after `.reveal`)
- Test: `e2e/site.spec.ts`

**Interfaces:**

- Produces: class `stagger-grid` on grids whose direct children are `.reveal` cards.

- [ ] **Step 1: Write the failing tests**

```ts
test('cards in a row reveal left to right', async ({ page, isMobile }) => {
  test.skip(isMobile, 'one column');
  await page.goto('/projects');
  const start = (i: number) =>
    page
      .locator('.stagger-grid > .reveal')
      .nth(i)
      .evaluate((el) => getComputedStyle(el).animationRangeStart);
  expect(await start(1)).not.toBe(await start(0));
});

test('every card is fully shown at the bottom of the page', async ({ page }) => {
  await page.goto('/projects');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect
    .poll(() =>
      page
        .locator('.stagger-grid > .reveal')
        .evaluateAll((els) => els.every((el) => getComputedStyle(el).opacity === '1')),
    )
    .toBe(true);
});
```

- [ ] **Step 2: Run and confirm the first test fails**

Run: `npx playwright test -g "cards in a row" --project=desktop`
Expected: FAIL, no `.stagger-grid`.

- [ ] **Step 3: Implement**

Add `stagger-grid` to both grids. In CSS (both guards), offset each card's reveal range by its column with `--col`. Set `--col` by `:nth-child` per breakpoint, matching Tailwind's `sm` (40rem, 2 columns) and `lg` (64rem, 3 columns):

```css
.stagger-grid > .reveal {
  animation-range: entry calc(var(--col, 0) * 24px) entry calc(120px + var(--col, 0) * 24px);
}
```

with `@media (width >= 40rem) { .stagger-grid > :nth-child(2n) { --col: 1 } }` and `@media (width >= 64rem) { .stagger-grid > * { --col: 0 } .stagger-grid > :nth-child(3n+2) { --col: 1 } .stagger-grid > :nth-child(3n) { --col: 2 } }`. The largest range end is 168px, under any card's height, so it completes at the bottom of the page.

- [ ] **Step 4: Run both tests, plus the filter view-transition test**

Run: `npx playwright test -g "cards in a row|every card|filter" --project=desktop --project=mobile`
Expected: PASS. The column test is skipped on mobile, which has one column.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: stagger card reveals by column" -- components/project-browser.tsx "app/(home)/page.tsx" app/global.css e2e/site.spec.ts
```

---

### Task 5: Pinned section labels

**Files:**

- Modify: `app/(home)/page.tsx` (label `<div>` of the Core skills section)
- Modify: `components/github-repos.tsx` (label `<div>`)
- Modify: `app/(home)/about/page.tsx` (`<h2>` in `Section`)
- Modify: `app/(home)/skills/page.tsx` (category `<h2>`)
- Test: `e2e/site.spec.ts`

**Interfaces:**

- Produces: none.

- [ ] **Step 1: Write the failing test**

```ts
test('section label stays pinned while its list scrolls', async ({ page, isMobile }) => {
  test.skip(isMobile, 'labels stack above their lists on small screens');
  await page.goto('/skills');
  const section = page.locator('section.accent-rule').first();
  const label = section.locator('h2');
  const sectionTop = await section.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await page.evaluate((y) => window.scrollTo(0, y + 120), sectionTop);
  await expect.poll(() => label.evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(80);
});
```

If the first skills section is not taller than about 300px, the builder points the test at the tallest section instead.

- [ ] **Step 2: Run and confirm it fails**

Run: `npx playwright test -g "section label stays pinned" --project=desktop`
Expected: FAIL, the label scrolled above 80px.

- [ ] **Step 3: Implement**

Add `lg:sticky lg:top-20 lg:self-start` to the home Core skills label `<div>`, the GitHub label `<div>` and the skills-page `<h2>`. Add `md:sticky md:top-20 md:self-start` to the about `Section` `<h2>`, because that grid splits at `md`. The 80px offset clears the 56px header.

- [ ] **Step 4: Run the test**

Run: `npx playwright test -g "section label|renders without errors" --project=desktop --project=mobile`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: pin section labels beside long lists" -- "app/(home)/page.tsx" components/github-repos.tsx "app/(home)/about/page.tsx" "app/(home)/skills/page.tsx" e2e/site.spec.ts
```

---

### Task 6: Section rule grows with reading progress

**Files:**

- Modify: `app/global.css` (the existing `.accent-rule::before` scroll block and `rule-grow` keyframes)
- Test: `e2e/site.spec.ts`

**Interfaces:**

- Consumes: existing `.accent-rule` and its `--section` view timeline.

- [ ] **Step 1: Write the failing test**

```ts
const ruleWidth = (page: Page, nth: number) =>
  page
    .locator('.accent-rule')
    .nth(nth)
    .evaluate((el) => ({
      rule: parseFloat(getComputedStyle(el, '::before').width),
      section: el.getBoundingClientRect().width,
    }));

test('section rule grows to full width as the section is read', async ({ page }) => {
  await page.goto('/about');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  // The last section's rule completes even at maximum scroll.
  await expect
    .poll(async () => {
      const { rule, section } = await ruleWidth(page, -1);
      return rule / section;
    })
    .toBeGreaterThan(0.99);
});
```

- [ ] **Step 2: Run and confirm it fails**

Run: `npx playwright test -g "section rule grows" --project=desktop`
Expected: FAIL, the rule is 48px wide.

- [ ] **Step 3: Implement**

Replace the `rule-grow` scale animation with a width animation on the same `::before`, over `animation-range: entry 40px entry 100%`. Keyframes: `0% { width: 0 } 25%, 45% { width: 3rem } 100% { width: 100% }`. The mark arrives, holds briefly, then extends. `entry 100%` is reached once a short section is fully in view, or once a tall section's top reaches the viewport top, so the rule always completes at maximum scroll. Keep the static `width: 3rem` for unsupported browsers and reduced motion. Update the block's comment.

- [ ] **Step 4: Run the test on both projects**

Run: `npx playwright test -g "section rule" --project=desktop --project=mobile`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: grow section rules with reading progress" -- app/global.css e2e/site.spec.ts
```

---

### Task 7: About timeline line draws in

**Files:**

- Modify: `app/(home)/about/page.tsx` (timeline `<ol>`: swap `border-l` for `timeline-line`)
- Modify: `app/global.css`
- Test: `e2e/site.spec.ts`

**Interfaces:**

- Produces: class `timeline-line`.

- [ ] **Step 1: Write the failing test**

```ts
test('timeline line draws as it scrolls into view', async ({ page }) => {
  await page.goto('/about');
  const line = page.locator('.timeline-line');
  const scale = () => line.evaluate((el) => getComputedStyle(el, '::before').scale);
  expect(await scale()).toBe('1 0');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(scale).toBe('none');
});
```

- [ ] **Step 2: Run and confirm it fails**

Run: `npx playwright test -g "timeline line draws" --project=desktop`
Expected: FAIL, no `.timeline-line`.

- [ ] **Step 3: Implement**

Replace `border-l` with `timeline-line` on the `<ol>`, keeping `pl-5`. Static CSS (outside any guard) draws the line as `::before` at `left: 0; top: 0; bottom: 0; width: 1px; background: var(--color-fd-border); transform-origin: top;`, so the dots at `left-[calc(-1.5rem-0.5px)]` still sit on it. Check this in a screenshot. Animated (both guards): `.timeline-line { view-timeline: --timeline block }` and `.timeline-line::before { animation: line-draw linear both; animation-timeline: --timeline; animation-range: entry 0% entry 100%; }` with `@keyframes line-draw { from { scale: 1 0; } }`. `entry 100%` completes at maximum scroll for both short and tall lists.

- [ ] **Step 4: Run the test, plus the existing timeline test**

Run: `npx playwright test -g "timeline" --project=desktop --project=mobile`
Expected: PASS, including `about page shows the timeline from dated content`.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: draw the about timeline line on scroll" -- "app/(home)/about/page.tsx" app/global.css e2e/site.spec.ts
```

---

### Task 8: Project page header steps in

**Files:**

- Modify: `app/(docs)/projects/[slug]/page.tsx`
- Test: `e2e/site.spec.ts`

**Interfaces:**

- Consumes: existing `.hero-step` class and the `--step` custom property from `app/global.css`.

Spec change (recorded here): the title gets no entrance animation. It already morphs from the card through the shared view transition, and a rise-in on it would play inside that morph. Only the summary and the facts step in.

- [ ] **Step 1: Write the failing test**

```ts
test('project page summary and facts step in on load', async ({ page }) => {
  await page.goto('/projects/work-order-management');
  const names = await page
    .locator('.hero-step')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName));
  expect(names).toEqual(['rise-in', 'rise-in']);
  expect(await page.locator('h1').evaluate((el) => el.closest('.hero-step'))).toBeNull();
});
```

- [ ] **Step 2: Run and confirm it fails**

Run: `npx playwright test -g "project page summary" --project=desktop`
Expected: FAIL, no `.hero-step` elements.

- [ ] **Step 3: Implement**

Add `hero-step` and `style={{ '--step': 1 } as CSSProperties}` to `DocsDescription`, which spreads its props onto the `<p>`. Do the same with `--step: 2` on the facts `<dl>`.

- [ ] **Step 4: Run the test, plus the navigation view-transition test**

Run: `npx playwright test -g "project page summary|navigating to a project" --project=desktop --project=mobile`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: step in the project page header" -- "app/(docs)/projects/[slug]/page.tsx" e2e/site.spec.ts
```

---

### Task 9: Motion rules note, reduced-motion pass, full verification

**Files:**

- Modify: `app/global.css` (the `Motion (dial 3)` comment block)
- Test: `e2e/site.spec.ts`

- [ ] **Step 1: Write the reduced-motion test**

```ts
test('new scroll effects are off and content is shown under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [path, selector] of [
    ['/', '.hero-handoff'],
    ['/', '.stagger-grid > .reveal'],
    ['/projects', '.cover-parallax'],
    ['/about', '.timeline-line'],
  ] as const) {
    await page.goto(path);
    const el = page.locator(selector).first();
    expect(await el.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    expect(await el.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  }
  expect(await page.locator('.timeline-line').evaluate((el) => getComputedStyle(el, '::before').animationName)).toBe(
    'none',
  );
});
```

- [ ] **Step 2: Run it**

Run: `npx playwright test -g "under reduced motion" --project=desktop`
Expected: PASS. If it fails, a rule is missing its media guard: fix the guard, not the test.

- [ ] **Step 3: Rewrite the motion comment**

Describe level 3 in four sentences: what triggers motion (reader actions, first look, scroll position), the scroll-linked effects (header, hero hand-off, cover parallax, column stagger, section rules, timeline line), that nothing loops, and what stays under reduced motion (the reading progress bar and pinned labels).

- [ ] **Step 4: Run the full gate**

Run: `npm run build && npm run types:check && npx eslint app components lib e2e && npx playwright test`
Expected: build succeeds, no type or lint errors, every Playwright test passes on desktop and mobile.

- [ ] **Step 5: Visual pass**

Against the production build, take Playwright screenshots of `/`, `/projects`, `/about` and `/projects/work-order-management` at 1280px and 375px, in light and dark, at the top and mid-scroll. Check for: no cover-frame edge showing, timeline dots on the line, the header readable over the hero, and nothing faded at the bottom. If Firefox is installed for Playwright (`npx playwright install --dry-run firefox`), load `/` in Firefox and confirm every element is fully visible with no scroll effects.

- [ ] **Step 6: Commit**

```bash
git commit -m "docs: describe motion level 3 in the motion rules" -- app/global.css e2e/site.spec.ts
```
