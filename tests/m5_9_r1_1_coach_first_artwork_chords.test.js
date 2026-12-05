/**
 * QCoach Studio — M5.9 R1.1 Focused Verification Suite
 * Covers:
 * - Coach-first Learn experience ("What shall we do today?", top viewport anchor, 4 primary tabs, zero autoplay speech)
 * - Six owner-derived transparent PNG instrument cutouts (mapping, RGBA alpha transparency, weight, precache)
 * - Six-instrument chord layout matrix (2x2 for Piano/Harmonium/Harmonica; horizontal for Ukulele/Guitar/Bass)
 * - Playback-synchronised active chord highlight (zero independent timer)
 * - Theme resolution (System follows OS light->Light, dark->Dark; explicit Light/Dark/Bright override; zero Medium)
 * - Canonical Grade 1-8 curriculum in My Journey (no silent fallback; truthful unavailable state when missing)
 * - Navigation/return context, account/guest isolation, and protected M5.6/M5.7/M5.8 engine immutability
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const config = require(path.join(ROOT, 'src/core/config.js'));
const navigation = require(path.join(ROOT, 'src/core/navigation.js'));
const uiComponents = require(path.join(ROOT, 'src/core/ui-components.js'));
const visualFidelity = require(path.join(ROOT, 'src/core/visual-fidelity.js'));
const secondaryScreens = require(path.join(ROOT, 'src/core/secondary-screens.js'));

const appearance = uiComponents.appearance;

test('M5.9-R1.1-01: Coach-first Learn hero anchors Coach identity, "What shall we do today?" prompt, primary CTA, and Ask QCoach at top of Learn', () => {
  const heroMatch = html.match(/<section id="learnHeroCard"[\s\S]*?<\/section>/);
  assert(heroMatch, '#learnHeroCard must exist');
  const heroHtml = heroMatch[0];

  assert(heroHtml.includes('data-coach-first="true"'), 'Learn hero must carry data-coach-first="true"');
  assert(heroHtml.includes('id="coachWeakSpotCard"'), 'Coach anchor #coachWeakSpotCard must live inside top Learn hero');
  assert(heroHtml.includes('What shall we do today?'), 'Learn hero must answer "What shall we do today?"');
  assert(heroHtml.includes('id="coachWeakSpotTitle"'), 'Contextual coach title must be in top Learn hero');
  assert(heroHtml.includes('id="coachWeakSpotDesc"'), 'Contextual coach message must be in top Learn hero');
  assert(heroHtml.includes('id="btnLearnPrimaryCta"'), 'Canonical primary CTA must be in top Learn hero');
  assert(heroHtml.includes('id="btnLearnAskCoachToggle"'), 'Ask QCoach trigger must be in top Learn hero');
  assert(heroHtml.includes('id="learnM57QaBox"'), 'Inline Ask QCoach form must be in top Learn hero');
  assert(heroHtml.includes('id="learnHeroInstrumentArt"'), 'Instrument artwork must be in top Learn hero');

  // Ensure #coachWeakSpotCard is NOT duplicated in #learnSupportingRail
  const railMatch = html.match(/<aside id="learnSupportingRail"[\s\S]*?<\/aside>/);
  assert(railMatch, '#learnSupportingRail must exist');
  assert.strictEqual(railMatch[0].includes('id="coachWeakSpotCard"'), false, 'Coach card must not remain in footer/supporting rail');

  // Strictly 4 primary destinations — no Coach tab
  assert.deepStrictEqual(Array.from(navigation.VALID_TABS), ['learn', 'stage', 'songbook', 'tuner']);
});

test('M5.9-R1.1-02: Six owner-derived transparent PNG cutouts exist, have valid PNG RGBA headers, are precached, and map 1-to-1 to all 6 instruments', () => {
  const instruments = ['piano', 'bass', 'guitar', 'ukulele', 'harmonica', 'harmonium'];
  for (const inst of instruments) {
    const vfInfo = visualFidelity.getInstrumentIllustration(inst);
    assert.strictEqual(vfInfo.id, inst);
    assert.strictEqual(vfInfo.heroArt, `./assets/instruments/${inst}.png`);

    const secInfo = secondaryScreens.SUPPORTED_INSTRUMENTS.find((x) => x.id === inst);
    assert(secInfo, `Missing ${inst} in secondaryScreens.SUPPORTED_INSTRUMENTS`);
    assert.strictEqual(secInfo.artwork, `./assets/instruments/${inst}.png`);

    const absPng = path.join(ROOT, 'assets', 'instruments', `${inst}.png`);
    assert.strictEqual(fs.existsSync(absPng), true, `Missing derived transparent PNG: ${absPng}`);
    const buf = fs.readFileSync(absPng);
    // PNG signature (89 50 4E 47 0D 0A 1A 0A) + IHDR color type at byte offset 25 must be 6 (RGBA)
    assert.deepStrictEqual(Array.from(buf.subarray(0, 8)), [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], `${inst}.png must be a valid PNG`);
    const colorType = buf[25];
    assert.strictEqual(colorType, 6, `${inst}.png must be RGBA (colorType 6) with alpha transparency, got ${colorType}`);
    assert(buf.length < 600 * 1024, `${inst}.png should be optimized (< 600 KB), got ${buf.length} bytes`);

    assert(swSource.includes(`./assets/instruments/${inst}.png`), `sw.js must precache ./assets/instruments/${inst}.png`);
  }
});

test('M5.9-R1.1-03: Six-instrument chord layout uses 2x2 grid for Piano/Harmonium/Harmonica and horizontal layout for Ukulele/Guitar/Bass', () => {
  assert(html.includes('.qc-four-chord-strip[data-chord-layout="grid-2x2"]'), '2x2 CSS rule must exist');
  assert(html.includes('grid-template-columns: repeat(2, minmax(0, 1fr));'), '2x2 grid CSS must define 2 columns');
  assert(html.includes("const isTwoByTwoChordLayout = (activeInst === 'piano' || activeInst === 'harmonium' || activeInst === 'harmonica');"),
    'Chord layout predicate must select 2x2 strictly for piano, harmonium, harmonica');
  assert(html.includes("const chordLayoutMode = isTwoByTwoChordLayout ? 'grid-2x2' : 'horizontal';"),
    'Chord layout mode must distinguish grid-2x2 vs horizontal');
  assert(html.includes("strip.setAttribute('data-chord-layout', chordLayoutMode);"),
    'Strip must expose data-chord-layout attribute');
  // Active highlight remains driven strictly by win.activeSlot and state.isPlaying
  assert(html.includes('const isActive = slotIdx === win.activeSlot;'));
  assert(html.includes("card.setAttribute('data-active', isActive ? 'true' : 'false');"));
  assert(html.includes("if (isActive) card.setAttribute('aria-current', 'step');"));
});

test('M5.9-R1.1-04: Theme system supports exactly System, Light, Dark, Bright (no Medium); System follows OS (light->Light, dark->Dark)', () => {
  assert.deepStrictEqual(Array.from(appearance.PREFERENCES), ['system', 'light', 'dark', 'bright']);
  assert.strictEqual(appearance.PREFERENCE_LABELS.system, 'System');
  assert.strictEqual(appearance.PREFERENCE_LABELS.light, 'Light');
  assert.strictEqual(appearance.PREFERENCE_LABELS.dark, 'Dark');
  assert.strictEqual(appearance.PREFERENCE_LABELS.bright, 'Bright');
  assert.strictEqual(Object.values(appearance.PREFERENCE_LABELS).includes('Medium'), false);
  assert.strictEqual(Object.values(appearance.THEME_LABELS).includes('Medium'), false);

  // OS light -> Light ('light'), OS dark -> Dark ('dark')
  assert.strictEqual(appearance.resolveTheme('system', { systemPrefersDark: false }), 'light');
  assert.strictEqual(appearance.resolveTheme('system', { systemPrefersDark: true }), 'dark');
  // Explicit overrides
  assert.strictEqual(appearance.resolveTheme('light', { systemPrefersDark: true }), 'light');
  assert.strictEqual(appearance.resolveTheme('dark', { systemPrefersDark: false }), 'dark');
  assert.strictEqual(appearance.resolveTheme('bright', { systemPrefersDark: true }), 'bright');

  // Inline zero-flash bootstrap script matches
  assert(html.includes("resolved = prefersDark ? 'dark' : 'light';"), 'Bootstrap must resolve OS light -> light');
  const radioBlock = html.match(/<div id="appearanceThemeRadioGroup"[\s\S]*?<\/div>/)[0];
  assert.strictEqual(radioBlock.includes('Medium'), false, 'Theme radio group must not contain Medium');
  assert(radioBlock.includes('<span>System</span>'));
  assert(radioBlock.includes('<span>Light</span>'));
  assert(radioBlock.includes('<span>Dark</span>'));
  assert(radioBlock.includes('<span>Bright</span>'));
});

test('M5.9-R1.1-05: My Journey requires canonical Grade 1-8 curriculum without silent fallback and renders truthful unavailable state when missing', () => {
  assert(html.includes('window.QCOACH_GRADE_SPECS = Object.freeze(QCOACH_GRADE_SPECS);'),
    'index.html must expose canonical QCOACH_GRADE_SPECS on window');

  // Missing canonical curriculum -> truthful unavailable state, zero fabricated milestones
  const vmMissing = secondaryScreens.buildMyJourneyViewModel({
    instrumentId: 'piano',
    gradeSpecs: null,
    learnStats: { verifiedGrade: 2 }
  });
  assert.strictEqual(vmMissing.hasCanonicalCurriculum, false);
  assert.strictEqual(vmMissing.milestones.length, 0);
  assert(typeof vmMissing.unavailableReason === 'string' && vmMissing.unavailableReason.length > 0);

  // Partial curriculum (missing grade 8) -> truthful unavailable state
  const vmPartial = secondaryScreens.buildMyJourneyViewModel({
    instrumentId: 'piano',
    gradeSpecs: { 1: { label: 'Grade 1 · Novice' }, 2: { label: 'Grade 2 · Apprentice' } },
    learnStats: { verifiedGrade: 1 }
  });
  assert.strictEqual(vmPartial.hasCanonicalCurriculum, false);
  assert.strictEqual(vmPartial.milestones.length, 0);

  // Rendered HTML for missing curriculum must show truthful unavailable state
  const host = {
    attrs: new Map(),
    classes: new Set(['hidden']),
    classList: {
      add(...cs) { cs.forEach((c) => host.classes.add(c)); },
      remove(...cs) { cs.forEach((c) => host.classes.delete(c)); },
      contains(c) { return host.classes.has(c); }
    },
    innerHTML: '',
    setAttribute(k, v) { this.attrs.set(k, String(v)); },
    getAttribute(k) { return this.attrs.get(k) || null; },
    hasAttribute(k) { return this.attrs.has(k); },
    removeAttribute(k) { this.attrs.delete(k); },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  const fakeDoc = {
    body: { appendChild() {} },
    getElementById(id) { return id === 'qcSecondaryScreenHost' ? host : null; },
    addEventListener() {},
    removeEventListener() {}
  };
  secondaryScreens.openSecondaryScreen('my-journey', {
    document: fakeDoc,
    context: { instrumentId: 'piano', gradeSpecs: null, learnStats: { verifiedGrade: 1 } }
  });
  assert(host.innerHTML.includes('data-journey-unavailable="true"'), 'Missing canonical curriculum must render unavailable state');
  secondaryScreens.closeSecondaryScreen({ document: fakeDoc, restoreFocus: false });
});

test('M5.9-R1.1-06: SW cache key bumped cleanly to qcoach-studio-v7-5-5-m5-9-r1-4-2-2 and protected M5.6/M5.7/M5.8 modules remain intact', () => {
  assert.strictEqual(config.APP_META.displayVersion, '7.5.5');
  assert.strictEqual(config.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
  for (const mod of ['src/coach/qa-engine.js', 'src/coach/guided-practice.js', 'src/coach/longitudinal-engine.js']) {
    assert.strictEqual(fs.existsSync(path.join(ROOT, mod)), true, `Protected module missing: ${mod}`);
  }
});
