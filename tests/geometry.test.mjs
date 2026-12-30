import { it } from 'node:test';
import { expect } from 'expect';
import {
    fill,
    handleOf,
    linePath,
    markAt,
    MAX_ZOOM,
    moveMark,
    pinch,
    place,
    placeLabel,
    reshape,
    settle,
    squareMarks,
    tidy,
} from 'react-photo-annotator';

const canvas = { width: 2000, height: 1000 };

it('draws a dot for a tap and otherwise ends exactly where the finger lifted', () => {
    expect(linePath([{ x: 5, y: 6 }])).toBe('M5 6h0.01');
    expect(
        linePath([
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 20, y: 10 },
        ]),
    ).toBe('M0 0Q10 0 15 5L20 10');
});

it('keeps labels on the photo, shrinking only those too long for it', () => {
    expect(placeLabel({ at: { x: 100, y: 500 }, text: 'Leak', size: 90 }, canvas)).toEqual({
        size: 90,
        width: 216,
        x: 100,
        y: 500,
    });
    const corner = placeLabel({ at: { x: 1990, y: 5 }, text: 'Leak', size: 90 }, canvas);
    expect(corner.x + 4 * 90 * 0.6).toBeLessThan(2000);
    expect(corner.y).toBe(90);
    const long = placeLabel({ at: { x: 900, y: 500 }, text: 'x'.repeat(60), size: 90 }, canvas);
    expect(long.size).toBeLessThan(90);
    expect(long.x).toBeGreaterThan(0);
    expect(long.x + 60 * long.size * 0.6).toBeLessThanOrEqual(2000);
});

it('picks a mark by its line, or anywhere inside once selected, preferring the newest', () => {
    const circle = {
        kind: 'circle',
        color: 'red',
        from: { x: 800, y: 700 },
        to: { x: 400, y: 300 },
    };
    const line = {
        kind: 'draw',
        color: 'red',
        points: [
            { x: 0, y: 0 },
            { x: 1000, y: 1000 },
        ],
    };
    const label = { kind: 'label', color: 'red', at: { x: 1500, y: 500 }, text: 'Leak', size: 90 };
    const at = (x, y, marks, selected = null) => markAt({ x, y }, marks, selected, 40, canvas);
    expect(at(400, 500, [circle])).toBe(0);
    expect(at(600, 500, [circle])).toBeNull();
    expect(at(600, 500, [circle], 0)).toBe(0);
    expect(at(410, 310, [circle])).toBeNull();
    expect(at(200, 220, [circle, line])).toBe(1);
    expect(at(200, 400, [circle, line])).toBeNull();
    expect(at(1600, 470, [label, circle])).toBe(0);
    expect(at(400, 420, [circle, line])).toBe(1);
});

it('moves every part of a mark, and a label from where it is shown', () => {
    const [from, to] = [
        { x: 10, y: 10 },
        { x: 0, y: 30 },
    ];
    expect(
        moveMark(
            { kind: 'circle', color: 'red', from: { x: 100, y: 100 }, to: { x: 200, y: 200 } },
            from,
            to,
            canvas,
        ),
    ).toMatchObject({ from: { x: 90, y: 120 }, to: { x: 190, y: 220 } });
    const label = { kind: 'label', color: 'red', at: { x: 1999, y: 500 }, text: 'Leak', size: 90 };
    const { x } = placeLabel(label, canvas);
    expect(moveMark(label, from, to, canvas)).toMatchObject({ at: { x: x - 10, y: 520 } });
});

it('tidies a rough ring into an oval but leaves other strokes as drawn', () => {
    const ring = Array.from({ length: 40 }, (_, i) => {
        const angle = (i / 39) * 2 * Math.PI;
        const wobble = 1 + 0.08 * Math.sin(5 * angle);
        return { x: 500 + 200 * wobble * Math.cos(angle), y: 400 + 120 * wobble * Math.sin(angle) };
    });
    expect(tidy('red', ring, canvas).kind).toBe('circle');
    expect(tidy('red', ring.slice(0, 28), canvas).kind).toBe('draw');
    const square = [
        [0, 0],
        [100, 0],
        [200, 0],
        [200, 100],
        [200, 200],
        [100, 200],
        [0, 200],
        [0, 100],
        [0, 0],
    ].map(([x, y]) => ({ x, y }));
    const zigzag = square.map(({ x }, i) => ({ x: x + i * 50, y: i % 2 ? 100 : 0 }));
    expect(tidy('red', zigzag, canvas)).toMatchObject({
        kind: 'draw',
        points: { 0: zigzag[0], 8: zigzag[8] },
    });
    expect(tidy('red', [{ x: 1, y: 1 }], canvas)).toMatchObject({
        kind: 'draw',
        points: [{ x: 1, y: 1 }],
    });
});

it('stores whole pixels, and nothing at all for an empty drawing', () => {
    expect(settle({ ...canvas, marks: [] })).toBeNull();
    expect(
        settle({
            ...canvas,
            marks: [
                { kind: 'arrow', color: 'red', from: { x: 1.4, y: 2.6 }, to: { x: 9.5, y: 3 } },
            ],
        }),
    ).toEqual({
        ...canvas,
        marks: [{ kind: 'arrow', color: 'red', from: { x: 1, y: 3 }, to: { x: 10, y: 3 } }],
    });
});

it('keeps the same spot between the fingers while zooming', () => {
    const frame = { width: 400, height: 600 };
    const photo = { width: 4000, height: 3000 };
    const under = { x: 1000, y: 1200 };
    const middle = { x: 180, y: 260 };
    const { scale, left, top } = place(frame, photo, pinch(frame, photo, 4, under, middle));
    expect(scale).toBeCloseTo(0.4);
    expect(left + under.x * scale).toBeCloseTo(middle.x);
    expect(top + under.y * scale).toBeCloseTo(middle.y);
});

it('zooms no further than the photo filling its frame, or the limit', () => {
    const frame = { width: 400, height: 600 };
    const photo = { width: 4000, height: 3000 };
    const whole = pinch(frame, photo, 0.2, { x: 0, y: 0 }, { x: 300, y: 500 });
    expect(place(frame, photo, whole)).toEqual({ scale: 0.1, left: 0, top: 150 });
    expect(pinch(frame, photo, 50, { x: 0, y: 0 }, { x: 0, y: 0 }).zoom).toBe(MAX_ZOOM);
    const corner = pinch(frame, photo, 4, { x: 0, y: 0 }, { x: 300, y: 500 });
    expect(place(frame, photo, corner)).toMatchObject({ left: 0, top: 0 });
});

it('fills its frame either way round, up to the limit', () => {
    const frame = { width: 400, height: 300 };
    expect(fill(frame, { width: 3000, height: 4000 })).toBeCloseTo(16 / 9);
    expect(fill(frame, { width: 4000, height: 2000 })).toBeCloseTo(1.5);
    expect(fill(frame, { width: 100, height: 4000 })).toBe(MAX_ZOOM);
});

it('resizes a label from its corner, keeping the opposite corner still', () => {
    const label = { kind: 'label', color: 'red', at: { x: 100, y: 300 }, text: 'Leak', size: 90 };
    const from = handleOf(label, canvas);
    expect(reshape(label, from, { x: from.x + 216, y: from.y + 117 }, canvas)).toMatchObject({
        size: 180,
        at: { x: 100, y: 390 },
    });
    expect(reshape(label, from, { x: -5000, y: -5000 }, canvas)).toMatchObject({ size: 36 });
    expect(reshape(label, from, { x: 50000, y: 50000 }, canvas)).toMatchObject({ size: 600 });
});

it('counts a joined emoji as one character', () => {
    const width = (text) => placeLabel({ at: { x: 100, y: 300 }, text, size: 90 }, canvas).width;
    expect(['⚠️', '👷🏽‍♀️', '🇬🇧', '🔧'].map(width)).toEqual([108, 108, 108, 108]);
});

it('leaves labels out of a square preview only when they would be cut', () => {
    const label = (x) => ({
        kind: 'label',
        color: 'red',
        at: { x, y: 500 },
        text: 'Leak',
        size: 90,
    });
    const circle = { kind: 'circle', color: 'red', from: { x: 0, y: 0 }, to: { x: 900, y: 900 } };
    expect(squareMarks({ ...canvas, marks: [label(450), label(800), circle] }).marks).toEqual([
        label(800),
        circle,
    ]);
});

it('stores a slow drawing with far fewer points, keeping both ends', () => {
    const points = Array.from({ length: 6000 }, (_, i) => ({ x: i / 10, y: 100 }));
    const [mark] = settle({ ...canvas, marks: [{ kind: 'draw', color: 'red', points }] }).marks;
    const stored = mark.kind === 'draw' ? mark.points : [];
    expect(stored.length).toBeLessThan(200);
    expect([stored[0], stored.at(-1)]).toEqual([
        { x: 0, y: 100 },
        { x: 600, y: 100 },
    ]);
});
