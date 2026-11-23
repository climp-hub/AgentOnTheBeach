import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
allowSandboxedNativeExecution({
  suite: "phaseDesign_intelligence",
  executables: ["python3"],
  operations: "Offline BM25 UI/UX design search: python3 vendor/tools/ui_ux_search/scripts/search.py reading the vendored catalog only.",
  writable: [],
  network: false,
  boundary: NATIVE_BOUNDARY
});
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { DesignIntelligenceService } from '../src/design/DesignIntelligenceService';
import { UiUxSearchTool } from '../src/tools/UiUxSearchTool';
import { DEFAULT_OFFICE_AGENTS } from '../src/presets/defaultOffice';
import { readFrontendSource, frontendSourceExists } from './helpers/frontendSource';

test('Phase 2: Design Intelligence Center & Offline Search Suite', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-design-test-'));
  PersistenceConfig.setDataDir(tempDir);

  const searchTool = new UiUxSearchTool();
  // WS6-F1: explicitly inject an isolated decisions-log destination inside this suite's temporary
  // directory. The repository's canonical docs/DESIGN_DECISIONS.md must never be written by tests.
  const isolatedDecisionsDoc = path.join(tempDir, 'DESIGN_DECISIONS.md');
  const canonicalDecisionsDoc = path.resolve(process.cwd(), 'docs', 'DESIGN_DECISIONS.md');
  const canonicalBefore = fs.existsSync(canonicalDecisionsDoc) ? fs.statSync(canonicalDecisionsDoc) : null; // metadata only
  const designService = new DesignIntelligenceService(searchTool, undefined, { decisionsDocPath: isolatedDecisionsDoc });

  t.after(() => {
    PersistenceConfig.resetDataDir();
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  });

  // =========================================================================
  // 1. Offline UI/UX Search Tool: Design Styles (styles.csv)
  // =========================================================================
  await t.test('1. Offline search returns style metadata without network requests', async () => {
    const res = await designService.search('minimal', 'style', 3);
    assert.ok(res, 'Search result should be defined');
    assert.strictEqual(res.domain, 'style');
    assert.strictEqual(res.file, 'styles.csv');
    assert.ok(Array.isArray(res.results), 'Results should be an array');
    assert.ok(res.results.length >= 1, 'Should find at least 1 match for "minimal"');

    const first = res.results[0];
    assert.ok(first['Style ID'] || first['Style Category'], 'Result should contain Style ID or Category');
    assert.ok(first['Keywords'], 'Result should contain Keywords');
    assert.ok(first['Best For'], 'Result should contain Best For recommendations');
    assert.ok(first['Light Mode ✓'] || first['Dark Mode ✓'], 'Result should specify light/dark support');
  });

  // =========================================================================
  // 2. Offline UI/UX Search Tool: Color Palettes (colors.csv)
  // =========================================================================
  await t.test('2. Offline search returns 5-color palettes with hex values', async () => {
    const res = await designService.search('dark', 'color', 3);
    assert.ok(res, 'Color search result should be defined');
    assert.strictEqual(res.domain, 'color');
    assert.strictEqual(res.file, 'colors.csv');
    assert.ok(res.results.length >= 1, 'Should find at least 1 palette');

    const first = res.results[0];
    assert.ok(first['Product Type'], 'Should have product type');
    assert.ok(first['Background'], 'Should have background hex');
    assert.ok(first['Primary'], 'Should have primary hex');
    assert.ok(first['Accent'], 'Should have accent hex');
    assert.match(first['Background'], /^#[0-9A-Fa-f]{6}$/, 'Background should be valid 6-digit hex');
    assert.match(first['Primary'], /^#[0-9A-Fa-f]{6}$/, 'Primary should be valid 6-digit hex');
  });

  // =========================================================================
  // 3. Offline UI/UX Search Tool: Typography (typography.csv)
  // =========================================================================
  await t.test('3. Offline search returns typography recommendations and font pairings', async () => {
    const res = await designService.search('sans', 'typography', 3);
    assert.ok(res, 'Typography result should be defined');
    assert.strictEqual(res.domain, 'typography');
    assert.strictEqual(res.file, 'typography.csv');
    assert.ok(res.results.length >= 1, 'Should find at least 1 typography pairing');

    const first = res.results[0];
    assert.ok(first['Font Pairing Name'], 'Should have Font Pairing Name');
    assert.ok(first['Heading Font'], 'Should specify Heading Font');
    assert.ok(first['Body Font'], 'Should specify Body Font');
    assert.ok(first['Mood/Style Keywords'], 'Should specify Mood keywords');
  });

  // =========================================================================
  // 4. Offline UI/UX Search Tool: UX Guidelines (ux-guidelines.csv)
  // =========================================================================
  await t.test('4. Offline search returns UX guidelines with Do/Don\'t heuristics', async () => {
    const res = await designService.search('contrast', 'ux', 3);
    assert.ok(res, 'UX guidelines result should be defined');
    assert.strictEqual(res.domain, 'ux');
    assert.strictEqual(res.file, 'ux-guidelines.csv');
    assert.ok(res.results.length >= 1, 'Should find contrast UX rules');

    const first = res.results[0];
    assert.ok(first['Category'], 'Should specify category');
    assert.ok(first['Issue'], 'Should specify issue title');
    assert.ok(first['Do'], 'Should specify Do recommendation');
    assert.ok(first['Don\'t'], 'Should specify Don\'t rule');
    assert.ok(first['Severity'], 'Should specify severity');
  });

  // =========================================================================
  // 5. Offline Design System Generator (BM25 Synthesis)
  // =========================================================================
  await t.test('5. Synthesizes complete design system recommendation offline', async () => {
    const res = await designService.generateRecommendation('modern enterprise dashboard');
    assert.ok(res, 'Recommendation result should be defined');
    assert.ok(res.design_system, 'Should contain design_system object');

    const ds = res.design_system;
    assert.ok(ds.project_name, 'Should have project_name');
    assert.ok(ds.style, 'Should have recommended style');
    assert.ok(ds.colors, 'Should have recommended colors');
    assert.ok(ds.typography, 'Should have recommended typography');
    assert.ok(ds.colors.background, 'Should specify background color');
    assert.ok(ds.colors.primary, 'Should specify primary color');
  });

  // =========================================================================
  // 6. Category Metadata & Domain Discovery
  // =========================================================================
  await t.test('6. Category metadata catalog returns all 5 domains with accurate counts', () => {
    const categories = designService.getCategories();
    assert.strictEqual(categories.length, 5, 'Should expose 5 design intelligence categories');

    const ids = categories.map(c => c.id);
    assert.ok(ids.includes('styles'), 'Should include styles');
    assert.ok(ids.includes('colors'), 'Should include colors');
    assert.ok(ids.includes('typography'), 'Should include typography');
    assert.ok(ids.includes('ux'), 'Should include ux');
    assert.ok(ids.includes('recommendation'), 'Should include recommendation');

    const styleCat = categories.find(c => c.id === 'styles')!;
    assert.strictEqual(styleCat.domain, 'style');
    assert.strictEqual(styleCat.sourceFile, 'styles.csv');
  });

  // =========================================================================
  // 7. Contrast Calculation & 4-Theme Invariant Compliance
  // =========================================================================
  await t.test('7. Evaluates WCAG 2.2 AA contrast ratios and compares against 4 enterprise themes', () => {
    // Pure black vs pure white is 21:1
    const maxRatio = DesignIntelligenceService.calculateContrastRatio('#000000', '#ffffff');
    assert.strictEqual(maxRatio, 21.0, 'Black vs white contrast ratio should be 21:1');

    // Test comparison with Obsidian Onyx theme
    const comparison = designService.compareTokens({
      background: '#141416',
      card: '#1c1d22',
      primary: '#8b5cf6',
      foreground: '#f3f4f6'
    }, 'obsidian');

    assert.ok(comparison.baseTheme, 'Should return base theme');
    assert.strictEqual(comparison.baseTheme.id, 'obsidian');
    assert.ok(comparison.diff.length > 0, 'Should return token diff list');
    assert.strictEqual(comparison.allPassAA, true, 'Obsidian Onyx tokens must meet WCAG 2.2 AA');

    // Verify all 4 themes are defined
    const themeIds = Object.keys(DesignIntelligenceService.THEMES);
    assert.ok(themeIds.includes('obsidian'));
    assert.ok(themeIds.includes('claude'));
    assert.ok(themeIds.includes('midnight'));
    assert.ok(themeIds.includes('slate'));
  });

  // =========================================================================
  // 8. Governed Proposal Submission (Liam Rossi)
  // =========================================================================
  await t.test('8. Liam Rossi (worker-designer) submits structured design proposal', () => {
    const proposal = designService.proposeDesign({
      title: 'Dark Minimal Cyber Theme for Alert Stream',
      objective: 'Adopt high-contrast dark palette with accessible orange alerts and emerald indicators.',
      authorId: 'worker-designer',
      styleId: 'minimalism-and-swiss-style',
      palette: {
        background: '#0f172a',
        card: '#1e293b',
        primary: '#38bdf8',
        accent: '#f97316',
        foreground: '#f8fafc'
      },
      typography: {
        headingFont: 'Outfit',
        bodyFont: 'Work Sans'
      },
      uxRules: ['WCAG 2.2 AA minimum 4.5:1 text contrast', '2px visible focus ring'],
      provenance: 'ui-ux-pro-max-skill (vendored offline BM25 catalog)'
    });

    assert.ok(proposal.id.startsWith('prop-design-'), 'Proposal should receive prop-design ID');
    assert.strictEqual(proposal.status, 'pending_review', 'Initial status must be pending_review');
    assert.strictEqual(proposal.authorId, 'worker-designer');
    assert.strictEqual(proposal.authorName, 'Liam Rossi');
    assert.ok(Array.isArray(proposal.contrastChecks), 'Should evaluate contrast checks');

    const allProposals = designService.getProposals();
    assert.ok(allProposals.some(p => p.id === proposal.id), 'Proposal must be persisted');
  });

  // =========================================================================
  // 9. Independent QA Review Gate (Author != Reviewer)
  // =========================================================================
  await t.test('9. Independent QA Gate: Author CANNOT review own design proposal', () => {
    const proposal = designService.proposeDesign({
      title: 'Autonomous Palette Review Proposal',
      objective: 'Verify independent QA check on proposal review',
      authorId: 'worker-designer'
    });

    // Attempt self-review by worker-designer -> MUST FAIL
    assert.throws(() => {
      designService.reviewProposal(
        proposal.id,
        'worker-designer', // Same as author!
        'approved_by_qa',
        'Self-approval attempt'
      );
    }, /Independent QA constraint violated: Proposal author "worker-designer" cannot review their own proposal\./);

    // Review by Marcus Brody (QA Lead) -> MUST SUCCEED
    const reviewed = designService.reviewProposal(
      proposal.id,
      'lead-marcus',
      'approved_by_qa',
      'Verified contrast ratios: Text 14.2:1 (Pass AA), Focus ring 3:1 (Pass). Three.js 3D invariants preserved.',
      'Marcus Brody'
    );

    assert.strictEqual(reviewed.status, 'approved_by_qa');
    assert.ok(reviewed.qaReview, 'Should contain qaReview metadata');
    assert.strictEqual(reviewed.qaReview.reviewerId, 'lead-marcus');
  });

  // =========================================================================
  // 10. Executive Boss Sign-off & Persistent Decision Logging
  // =========================================================================
  await t.test('10. Boss approves QA-reviewed proposal and logs formal decision to JSON & Markdown', () => {
    const proposal = designService.proposeDesign({
      title: 'Enterprise High-Contrast Dashboard Palette',
      objective: 'Adopt verified high-contrast palette for mission control dashboard',
      authorId: 'worker-designer',
      palette: {
        background: '#141416',
        card: '#1c1d22',
        primary: '#8b5cf6',
        foreground: '#f3f4f6'
      }
    });

    // Boss cannot approve directly before QA review
    assert.throws(() => {
      designService.approveProposal(proposal.id, 'boss-user');
    }, /Proposal cannot be approved by executive: status is "pending_review"\. Must be "approved_by_qa" first\./);

    // Marcus reviews
    designService.reviewProposal(proposal.id, 'lead-marcus', 'approved_by_qa', 'All invariants pass.');

    // Boss approves
    const approved = designService.approveProposal(proposal.id, 'boss-user', 'Human Boss');
    assert.strictEqual(approved.status, 'approved');
    assert.strictEqual(approved.bossApproval?.approverId, 'boss-user');

    // Check decisions store
    const decisions = designService.getDecisions();
    assert.ok(decisions.length >= 1, 'Should record at least one formal decision');
    const lastDecision = decisions[decisions.length - 1];
    assert.strictEqual(lastDecision.proposalId, proposal.id);
    assert.strictEqual(lastDecision.designer, 'Liam Rossi');
    assert.strictEqual(lastDecision.qaReviewer, 'Marcus Brody');
    assert.strictEqual(lastDecision.approvedBy, 'Human Boss');

    // Check the decisions log (WS6-F1: the injected isolated destination, not the repository document)
    const docPath = isolatedDecisionsDoc;
    assert.equal(designService.getDesignDecisionsDocPath(), isolatedDecisionsDoc, 'service writes to the injected destination');
    assert.ok(fs.existsSync(docPath), 'docs/DESIGN_DECISIONS.md must exist');
    const docContent = fs.readFileSync(docPath, 'utf8');
    assert.ok(docContent.includes(proposal.title), 'docs/DESIGN_DECISIONS.md must log approved proposal title');
    assert.ok(docContent.includes('Marcus Brody'), 'docs/DESIGN_DECISIONS.md must record QA reviewer');
    assert.ok(docContent.includes('Human Boss'), 'docs/DESIGN_DECISIONS.md must record executive signoff');
    // The repository's canonical document is untouched (metadata only; its content is never read here).
    const canonicalAfter = fs.existsSync(canonicalDecisionsDoc) ? fs.statSync(canonicalDecisionsDoc) : null;
    assert.deepEqual(
      canonicalAfter && [canonicalAfter.size, canonicalAfter.mtimeMs, canonicalAfter.ino],
      canonicalBefore && [canonicalBefore.size, canonicalBefore.mtimeMs, canonicalBefore.ino],
      'canonical docs/DESIGN_DECISIONS.md must not be modified by tests'
    );
  });

  // =========================================================================
  // 11. Worker Assignment: Liam Rossi in defaultOffice Roster
  // =========================================================================
  await t.test('11. Liam Rossi is registered with UI/UX skills and reports to Alex Chen', () => {
    const designer = DEFAULT_OFFICE_AGENTS.find(a => a.id === 'worker-designer');
    assert.ok(designer, 'worker-designer must exist in DEFAULT_OFFICE_AGENTS');
    assert.strictEqual(designer.name, 'Liam Rossi');
    assert.strictEqual(designer.department, 'Engineering & Automation');
    assert.strictEqual(designer.reportsTo, 'lead-alex');
    assert.ok(designer.skills.includes('ui-design'), 'Must have ui-design skill');
    assert.ok(designer.skills.includes('design-system'), 'Must have design-system skill');
    assert.ok(designer.permissions.allowedTools.includes('ui_ux_search'), 'Must be allowed to run ui_ux_search tool');

    const leadAlex = DEFAULT_OFFICE_AGENTS.find(a => a.id === 'lead-alex')!;
    assert.ok(leadAlex.directReports.includes('worker-designer'), 'Alex Chen must list worker-designer in directReports');

    // Request design task
    const task = designService.requestDesignTask('Investigate dark mode telemetry tokens', 'Human Boss');
    assert.ok(task, 'Task should be created');
    assert.strictEqual(task.assignedWorkerId, 'worker-designer');
    assert.strictEqual(task.assignedLeadId, 'lead-alex');
  });

  // =========================================================================
  // 12. Frontend UI Contract in public/index.html
  // =========================================================================
  await t.test('12. public/index.html includes Design Center view, Command Palette commands, and modals', () => {
    const html = readFrontendSource();

    // Nav Item & Section
    assert.ok(html.includes('id="tab-setting-design"'), 'Should contain tab-setting-design nav button');
    assert.ok(html.includes('id="settings-section-design"'), 'Should contain settings-section-design section view');

    // Key Elements
    assert.ok(html.includes('id="design-search-input"'), 'Should contain search input');
    assert.ok(html.includes('id="btn-design-search"'), 'Should contain search button');
    assert.ok(html.includes('id="btn-request-design-task"'), 'Should contain request design task button');
    assert.ok(html.includes('id="design-results-grid"'), 'Should contain results grid');
    assert.ok(html.includes('id="design-token-diff-panel"'), 'Should contain token diff panel');
    assert.ok(html.includes('id="design-proposals-list"'), 'Should contain proposals list');
    assert.ok(html.includes('id="design-decisions-list"'), 'Should contain decisions list');

    // Modals
    assert.ok(html.includes('id="modal-request-design"'), 'Should contain request design modal');
    assert.ok(html.includes('id="modal-review-design"'), 'Should contain QA review modal');

    // Command Palette integration
    assert.ok(html.includes('id: \'design-styles\''), 'Command palette must have design-styles');
    assert.ok(html.includes('id: \'design-palettes\''), 'Command palette must have design-palettes');
    assert.ok(html.includes('id: \'design-typography\''), 'Command palette must have design-typography');
    assert.ok(html.includes('id: \'design-ux\''), 'Command palette must have design-ux');
    assert.ok(html.includes('id: \'design-recommend\''), 'Command palette must have design-recommend');
    assert.ok(html.includes('id: \'nav-design\''), 'Command palette must have nav-design');

    // 4 Enterprise Themes present
    assert.ok(html.includes('Obsidian Onyx'), 'Must showcase Obsidian Onyx theme');
    assert.ok(html.includes('Claude Warm Dark'), 'Must showcase Claude Warm Dark theme');
    assert.ok(html.includes('Midnight Monochrome'), 'Must showcase Midnight Monochrome theme');
    assert.ok(html.includes('Executive Slate'), 'Must showcase Executive Slate theme');
  });
});
