import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.goto('/tests/e2e/annotator.html');
});

async function gesture(page, from, to = from, cancel = false) {
    const stage = page.getByRole('img', { name: 'Photo being annotated' });
    await expect(stage).toBeVisible();
    const { x, y } = await stage.boundingBox();
    await page.mouse.move(x + from[0], y + from[1]);
    await page.mouse.down();
    await page.mouse.move(x + to[0], y + to[1]);
    if (cancel) {
        await stage.dispatchEvent('pointercancel', {
            pointerId: 1,
            isPrimary: true,
            bubbles: true,
        });
    }
    await page.mouse.up();
}

test('saves a consumer-defined triangle in source coordinates', async ({ page }) => {
    await page.getByRole('button', { name: 'Triangle' }).click();
    await gesture(page, [220, 40], [320, 100]);
    await expect(page.locator('svg path[d="M540 80L640 200L440 200Z"]')).toBeVisible();
    await page.getByRole('button', { name: 'Save annotations' }).click();
    await expect(page.getByLabel('Saved annotations')).toHaveText(
        JSON.stringify({
            width: 800,
            height: 400,
            marks: [
                {
                    kind: 'shape',
                    shape: 'triangle',
                    color: '#E5322D',
                    from: { x: 440, y: 80 },
                    to: { x: 640, y: 200 },
                },
            ],
        }),
    );
});

test('discards cancelled gestures and cleared draft labels', async ({ page }) => {
    await gesture(page, [50, 40], [150, 100], true);
    await expect(page.locator('svg ellipse')).toHaveCount(0);
    await page.getByRole('button', { name: 'Label' }).click();
    await gesture(page, [50, 40], [50, 40]);
    await page.getByLabel('Label text').fill('Discard this label');
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(page.getByLabel('Label text')).toHaveCount(0);
    await page.getByRole('button', { name: 'Save annotations' }).click();
    await expect(page.getByLabel('Saved annotations')).toHaveText('null');
});

test('keeps editor shortcuts out of custom toolbar inputs', async ({ page }) => {
    await gesture(page, [50, 40], [150, 100]);
    await gesture(page, [100, 100], [100, 100]);
    await expect(page.getByRole('button', { name: 'Remove selected mark' })).toBeVisible();
    await page.getByRole('button', { name: 'Use custom toolbar' }).click();
    const note = page.getByLabel('Inspection note');
    await note.press('End');
    await note.press('Backspace');
    await expect(note).toHaveValue('Sea');
    await page.getByRole('button', { name: 'Save annotations' }).click();
    const saved = JSON.parse(await page.getByLabel('Saved annotations').textContent());
    expect(saved.marks).toHaveLength(1);
    expect(saved.marks[0].kind).toBe('circle');
});

test('creates, trims, reopens and edits a text annotation', async ({ page }) => {
    await page.getByRole('button', { name: 'Label', exact: true }).click();
    await gesture(page, [50, 40]);
    await page.getByLabel('Label text').fill('  Check seal  ');
    await page.getByRole('button', { name: 'Add label' }).click();
    await gesture(page, [50, 35]);
    await gesture(page, [50, 35]);
    const input = page.getByLabel('Label text');
    await expect(input).toHaveValue('Check seal');
    await input.fill('Updated seal');
    await input.press('Enter');
    await page.getByRole('button', { name: 'Save annotations' }).click();

    const saved = JSON.parse(await page.getByLabel('Saved annotations').textContent());
    expect(saved).toEqual({
        width: 800,
        height: 400,
        marks: [
            {
                kind: 'label',
                color: '#E5322D',
                at: { x: 100, y: 80 },
                size: 36,
                text: 'Updated seal',
            },
        ],
    });
});

test('draws a freehand stroke in source coordinates', async ({ page }) => {
    await page.getByRole('button', { name: 'Draw', exact: true }).click();
    await gesture(page, [40, 50], [100, 80]);
    await page.getByRole('button', { name: 'Save annotations' }).click();

    await expect(page.getByLabel('Saved annotations')).toHaveText(
        JSON.stringify({
            width: 800,
            height: 400,
            marks: [
                {
                    kind: 'draw',
                    color: '#E5322D',
                    points: [
                        { x: 80, y: 100 },
                        { x: 200, y: 160 },
                    ],
                },
            ],
        }),
    );
});

test('moves, recolors, undoes and clears an annotation', async ({ page }) => {
    await page.getByRole('button', { name: 'Arrow', exact: true }).click();
    await gesture(page, [40, 50], [100, 50]);
    await gesture(page, [70, 50]);
    await page.getByRole('button', { name: 'Blue', exact: true }).click();
    await gesture(page, [70, 50], [90, 70]);
    await page.getByRole('button', { name: 'Save annotations' }).click();
    let saved = JSON.parse(await page.getByLabel('Saved annotations').textContent());
    expect(saved.marks).toEqual([
        {
            kind: 'arrow',
            color: '#1F7AE0',
            from: { x: 120, y: 140 },
            to: { x: 240, y: 140 },
        },
    ]);

    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await page.getByRole('button', { name: 'Save annotations' }).click();
    saved = JSON.parse(await page.getByLabel('Saved annotations').textContent());
    expect(saved.marks).toEqual([
        {
            kind: 'arrow',
            color: '#1F7AE0',
            from: { x: 80, y: 100 },
            to: { x: 200, y: 100 },
        },
    ]);

    await page.getByRole('button', { name: 'Clear all' }).click();
    await page.getByRole('button', { name: 'Save annotations' }).click();
    await expect(page.getByLabel('Saved annotations')).toHaveText('null');
});

test('supports keyboard deletion and undo in the editor', async ({ page }) => {
    const stage = page.getByRole('img', { name: 'Photo being annotated' });
    await gesture(page, [50, 40], [150, 100]);
    await gesture(page, [100, 100]);
    await stage.press('Delete');
    await page.getByRole('button', { name: 'Save annotations' }).click();
    await expect(page.getByLabel('Saved annotations')).toHaveText('null');

    await stage.press('Control+z');
    await page.getByRole('button', { name: 'Save annotations' }).click();
    const saved = JSON.parse(await page.getByLabel('Saved annotations').textContent());
    expect(saved.marks).toEqual([
        {
            kind: 'circle',
            color: '#E5322D',
            from: { x: 100, y: 80 },
            to: { x: 300, y: 200 },
        },
    ]);
});

test('composes overlays and replaces saved mark rendering', async ({ page }) => {
    await page.getByRole('button', { name: 'Show overlay' }).click();
    await gesture(page, [50, 40], [150, 100]);
    await expect(page.locator('svg rect[aria-label="Custom rendered mark"]')).toBeVisible();
    const highlight = page.locator('svg rect[aria-label="Custom highlight"]');
    await expect(highlight).toBeVisible();
    await expect(highlight).toHaveAttribute('width', '200');
    await expect(highlight).toHaveAttribute('height', '100');
    expect(Number(await highlight.getAttribute('stroke-width'))).toBeCloseTo(5.6);
});

test('extends the exported palette with a consumer-defined color', async ({ page }) => {
    await page.goto('/tests/e2e/annotator.html?palette');
    await page.getByRole('button', { name: 'Purple', exact: true }).click();
    await gesture(page, [50, 40], [150, 100]);
    await page.getByRole('button', { name: 'Save annotations' }).click();

    const saved = JSON.parse(await page.getByLabel('Saved annotations').textContent());
    expect(saved.marks).toEqual([
        {
            kind: 'circle',
            color: '#8B5CF6',
            from: { x: 100, y: 80 },
            to: { x: 300, y: 200 },
        },
    ]);
});
