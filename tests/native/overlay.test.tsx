import * as geometry from 'react-photo-annotator';
import type { Mark } from 'react-photo-annotator';
import { render, screen } from '@testing-library/react-native';
import { Circle, MarkupOverlay, Marks, useMarkupOverlay } from 'react-photo-annotator/react-native';
import { Rect } from 'react-native-svg';

const canvas = { width: 400, height: 200 };
const from = { x: 10, y: 20 };
const to = { x: 40, y: 60 };

function Highlight() {
    const { canvas, stroke } = useMarkupOverlay();
    return (
        <Rect
            testID="custom-highlight"
            x={from.x}
            y={from.y}
            width={canvas.width / 4}
            height={canvas.height / 4}
            strokeWidth={stroke}
            fill="#FFCC1A"
        />
    );
}

it('composes built-in shapes with caller-provided SVG in photo coordinates', async () => {
    await render(
        <MarkupOverlay {...canvas} fit="cover">
            <Circle from={from} to={to} color="#E5322D" />
            <Highlight />
        </MarkupOverlay>,
    );
    const { props } = screen.getByTestId('custom-highlight');
    expect(props).toMatchObject({ x: 10, y: 20, width: 100, height: 50 });
    expect(props.strokeWidth).toBeCloseTo(2.8);
});

it('lets a consumer replace the rendering of a saved mark', async () => {
    const renderMark = jest.fn(() => <Highlight />);
    const mark = { kind: 'circle' as const, from, to, color: '#E5322D' };
    await render(<Marks markup={{ ...canvas, marks: [mark] }} renderMark={renderMark} />);
    expect(renderMark).toHaveBeenCalledWith(mark, 0);
    expect(screen.getByTestId('custom-highlight')).toBeOnTheScreen();
});

it('only serializes the changing path when drawing over saved strokes', async () => {
    const points = Array.from({ length: 5000 }, (_, x) => ({ x, y: x % 30 }));
    const saved: Mark<'draw'> = { kind: 'draw', color: '#111111', points };
    const pen: Mark<'draw'> = {
        kind: 'draw',
        color: '#E5322D',
        points: [{ x: 20, y: 10 }],
    };
    const serialize = jest.spyOn(geometry, 'linePath');
    try {
        const dimensions = { width: 5000, height: 3000 };
        const view = await render(<Marks markup={{ ...dimensions, marks: [saved, pen] }} />);
        expect(serialize.mock.calls.map(([points]) => points.length)).toEqual([5000, 1]);

        serialize.mockClear();
        const next = { ...pen, points: [...pen.points, { x: 50, y: 60 }] };
        await view.rerender(<Marks markup={{ ...dimensions, marks: [saved, next] }} />);
        expect(serialize.mock.calls.map(([points]) => points.length)).toEqual([2]);
        expect(serialize.mock.results[0].value).toBe('M20 10L50 60');
    } finally {
        serialize.mockRestore();
    }
});
