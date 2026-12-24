# Motion level 3 across the site — design

**Intent.** Raise the site's motion from "fades and hovers" to the full MOTION 3 level (parallax, pinning, choreography), so the portfolio feels fluid to recruiters browsing it, without giving up its static, fast pages.

**Approaches.**

- **A. CSS scroll-driven animations on the existing motion system (picked by the owner).** No dependency, no new client JS, pages stay SSG. Scroll-linked effects run only where `animation-timeline` is supported; elsewhere the page is static and complete.
- B. Motion (Framer Motion) library: consistent across browsers, spring physics, but ~35 KB JS and client components against the PRD's "minimal client JS". Rejected.
- C. GSAP + ScrollTrigger + smooth scroll: most cinematic, heaviest, smooth-scroll hijack hurts keyboard and assistive-tech users. Rejected.

**Goals (each effect with its purpose, per antislop R-19).**

1. **Header on scroll**: the top nav gains its border and background only after the first ~80px of scroll (`scroll()` timeline). Purpose: separates nav from content once content passes under it.
2. **Hero hand-off**: as the hero scrolls out, its text drifts up slower than the page and fades slightly (`view()` exit range). Purpose: the intro steps back as the work comes forward.
3. **Cover parallax**: the image inside every project cover frame moves a few percent against the scroll, inside its clipped frame (`translate`, so it composes with the existing hover `scale`). Purpose: depth on the main visual of each card.
4. **Card choreography**: cards in a grid row reveal left to right, staggered by column via the reveal's animation range. Purpose: the eye reads a row in order instead of all at once.
5. **Pinned section labels**: in two-column sections (home skills, GitHub, about, skills page) the label column stays pinned (`position: sticky`) while its list scrolls, on large screens. Purpose: the reader keeps the section's name in view through long lists.
6. **Section progress rule**: each section's navy accent rule grows from its short mark toward full width as the reader moves through the section. Purpose: orientation on long pages.
7. **About timeline**: the timeline's vertical line draws as it scrolls through view. Purpose: shows time passing in reading order.
8. **Project detail header**: title, summary and facts use the same load sequence as the home hero. Purpose: consistent first look on every entry page.

**Non-goals.** No loops or ambient motion. No smooth-scroll hijacking or cursor followers. No new library or client JS. No new content (the project detail page has no cover, so there is no cover-to-page morph; the title already morphs).

**Anti-goals.** Everything moving at once with no focal point; layout shift or horizontal overflow from parallax; any effect that hides content when the animation is unsupported or off.

**Constraints.**

- All animations sit inside `@media (prefers-reduced-motion: no-preference)`; scroll-linked ones also inside `@supports (animation-timeline: view())`. Pinning is layout, not motion, and stays on.
- Unsupported browsers show the final state of every element.
- The motion rules comment in `app/global.css` is updated to describe level 3.

**Left to the builder.** Exact distances, ranges and durations; which selectors carry each effect.

**Proof.** `npm run build`, typecheck, lint; Playwright on the production build at 1280px and 375px in light and dark: screenshots mid-scroll, no horizontal overflow, no console errors; a `reducedMotion: 'reduce'` pass showing every element at rest and visible; a Firefox pass if installed, showing content complete without the scroll effects.
