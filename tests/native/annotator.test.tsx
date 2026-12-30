import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { defineShape, type Markup } from 'react-photo-annotator';
import { annotationColors, PhotoAnnotator } from 'react-photo-annotator/react-native';
import { Pressable, Text } from 'react-native';

const canvas = { width: 800, height: 400 };
const source = { uri: 'file:///photo.jpg' };
const stage = () => screen.getByLabelText('Photo being annotated');
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const event = (x: number, y: number) => ({
    nativeEvent: {
        target: 1,
        locationX: x,
        locationY: y,
        touches: [{ target: 1, locationX: x, locationY: y }],
    },
});

async function draw(from: [number, number], to = from) {
    await fireEvent(stage(), 'responderGrant', event(...from));
    await fireEvent(stage(), 'responderMove', event(...to));
    await fireEvent(stage(), 'responderRelease', event(...to));
}

it('saves a chosen colour and photo-pixel coordinates after undoing a second mark', async () => {
    const save = jest.fn();
    await render(<PhotoAnnotator source={source} canvas={canvas} onSave={save} />);
    await fireEvent.layout(stage(), { width: 400, height: 400 });
    await fireEvent.press(screen.getByRole('radio', { name: 'Blue' }));
    await draw([50, 130], [150, 180]);
    await fireEvent.press(screen.getByRole('radio', { name: 'Arrow' }));
    await draw([200, 150], [300, 200]);
    await press('Undo');

    expect(save).not.toHaveBeenCalled();
    await press('Save annotations');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({
        ...canvas,
        marks: [
            {
                kind: 'circle',
                color: '#1F7AE0',
                from: { x: 100, y: 60 },
                to: { x: 300, y: 160 },
            },
        ],
    });
});

it('ignores a drag starting in the letterbox and saves a trimmed, unsubmitted label', async () => {
    const save = jest.fn();
    await render(<PhotoAnnotator source={source} canvas={canvas} onSave={save} />);
    await fireEvent.layout(stage(), { width: 400, height: 400 });
    await draw([40, 50], [120, 80]);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('radio', { name: 'Label' }));
    await draw([100, 160]);
    await fireEvent.changeText(screen.getByLabelText('Label text'), '  Check seal  ');
    await press('Save annotations');

    expect(save).toHaveBeenCalledWith({
        ...canvas,
        marks: [
            {
                kind: 'label',
                color: '#E5322D',
                at: { x: 200, y: 120 },
                size: 36,
                text: 'Check seal',
            },
        ],
    });
});

it('can remove a saved annotation without mutating the caller’s drawing', async () => {
    const save = jest.fn();
    const initialMarkup: Markup = {
        ...canvas,
        marks: [
            {
                kind: 'arrow',
                color: '#111111',
                from: { x: 200, y: 100 },
                to: { x: 400, y: 100 },
            },
        ],
    };
    await render(
        <PhotoAnnotator
            source={source}
            canvas={canvas}
            initialMarkup={initialMarkup}
            onSave={save}
        />,
    );
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await draw([125, 50]);
    await press('Remove selected mark');
    await press('Save annotations');
    expect(save).toHaveBeenLastCalledWith(null);

    await press('Undo');
    await press('Save annotations');
    expect(save).toHaveBeenLastCalledWith(initialMarkup);
    expect(initialMarkup.marks).toHaveLength(1);
});

it('lets callers supply their own controls while retaining drawing and saving', async () => {
    const save = jest.fn();
    await render(
        <PhotoAnnotator
            source={source}
            canvas={canvas}
            onSave={save}
            initialColor="#123456"
            renderControls={({ editor, save }) => (
                <>
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => editor.chooseTool('arrow')}
                    >
                        <Text>Point here</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={save}>
                        <Text>Apply</Text>
                    </Pressable>
                </>
            )}
        />,
    );
    expect(screen.queryByRole('button', { name: 'Save annotations' })).toBeNull();
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await press('Point here');
    await draw([40, 50], [100, 50]);
    await press('Apply');
    expect(save).toHaveBeenCalledWith({
        ...canvas,
        marks: [
            {
                kind: 'arrow',
                color: '#123456',
                from: { x: 80, y: 100 },
                to: { x: 200, y: 100 },
            },
        ],
    });
});

it('draws, saves, reopens and resizes a consumer-defined triangle', async () => {
    const save = jest.fn();
    const triangle = defineShape({
        name: 'triangle',
        label: 'Triangle',
        outline: ({ from, to }) => [
            { x: (from.x + to.x) / 2, y: from.y },
            { x: to.x, y: to.y },
            { x: from.x, y: to.y },
        ],
    });
    const shapes = [triangle];
    const view = await render(
        <PhotoAnnotator source={source} canvas={canvas} shapes={shapes} onSave={save} />,
    );
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await fireEvent.press(screen.getByRole('radio', { name: 'Triangle' }));
    await draw([50, 40], [150, 100]);
    await press('Save annotations');
    const saved: Markup = {
        ...canvas,
        marks: [
            {
                kind: 'shape',
                shape: 'triangle',
                color: '#E5322D',
                from: { x: 100, y: 80 },
                to: { x: 300, y: 200 },
            },
        ],
    };
    expect(save).toHaveBeenLastCalledWith(saved);

    await view.rerender(
        <PhotoAnnotator
            key="reopened"
            source={source}
            canvas={canvas}
            shapes={shapes}
            initialMarkup={saved}
            onSave={save}
        />,
    );
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await draw([100, 76]);
    expect(screen.queryByRole('button', { name: 'Remove selected mark' })).toBeNull();
    await draw([100, 100]);
    await draw([150, 100], [180, 120]);
    await press('Save annotations');
    expect(save).toHaveBeenLastCalledWith({
        ...canvas,
        marks: [{ ...saved.marks[0], to: { x: 360, y: 240 } }],
    });
});

it('discards a native gesture when the responder is terminated', async () => {
    const save = jest.fn();
    await render(<PhotoAnnotator source={source} canvas={canvas} onSave={save} />);
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await fireEvent(stage(), 'responderGrant', event(40, 50));
    await fireEvent(stage(), 'responderMove', event(100, 80));
    await fireEvent(stage(), 'responderTerminate', event(100, 80));
    await press('Save annotations');
    expect(save).toHaveBeenLastCalledWith(null);

    await draw([40, 50], [100, 80]);
    await press('Save annotations');
    expect(save).toHaveBeenLastCalledWith({
        ...canvas,
        marks: [
            {
                kind: 'circle',
                color: '#E5322D',
                from: { x: 80, y: 100 },
                to: { x: 200, y: 160 },
            },
        ],
    });
});

it('bounds a long freehand stroke and preserves both endpoints when saved', async () => {
    const save = jest.fn();
    await render(
        <PhotoAnnotator source={source} canvas={canvas} onSave={save} initialTool="draw" />,
    );
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await fireEvent(stage(), 'responderGrant', event(10, 25));
    const move = stage().props.onResponderMove;
    await act(() => {
        for (let i = 0; i < 4500; i++) move(event(30 + (i % 250), i % 2 ? 140 : 40));
        move(event(380, 165));
    });
    await fireEvent(stage(), 'responderRelease', event(380, 165));
    await press('Save annotations');
    const { marks }: Markup = save.mock.lastCall![0];
    expect(marks).toHaveLength(1);
    const [stroke] = marks;
    if (stroke.kind !== 'draw') throw new Error('Expected a freehand stroke');
    expect(stroke.points.length).toBeGreaterThan(1000);
    expect(stroke.points.length).toBeLessThanOrEqual(4096);
    expect(stroke.points[0]).toEqual({ x: 20, y: 50 });
    expect(stroke.points.at(-1)).toEqual({ x: 760, y: 330 });
});

it('moves and recolors a selected arrow in photo coordinates', async () => {
    const save = jest.fn();
    await render(
        <PhotoAnnotator source={source} canvas={canvas} onSave={save} initialTool="arrow" />,
    );
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await draw([40, 50], [100, 50]);
    await draw([70, 50]);
    await fireEvent.press(screen.getByRole('radio', { name: 'Blue' }));
    await draw([70, 50], [90, 70]);
    await press('Save annotations');

    expect(save).toHaveBeenLastCalledWith({
        ...canvas,
        marks: [
            {
                kind: 'arrow',
                color: '#1F7AE0',
                from: { x: 120, y: 140 },
                to: { x: 240, y: 140 },
            },
        ],
    });
});

it('reopens an existing label for editing and saves the replacement text', async () => {
    const save = jest.fn();
    const initialMarkup: Markup = {
        ...canvas,
        marks: [
            {
                kind: 'label',
                color: '#E5322D',
                at: { x: 200, y: 200 },
                size: 36,
                text: 'Original',
            },
        ],
    };
    await render(
        <PhotoAnnotator
            source={source}
            canvas={canvas}
            initialMarkup={initialMarkup}
            onSave={save}
        />,
    );
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await draw([100, 90]);
    await draw([100, 90]);
    const input = screen.getByLabelText('Label text');
    expect(input).toHaveProp('value', 'Original');
    await fireEvent.changeText(input, 'Updated');
    await fireEvent(input, 'submitEditing');
    await press('Save annotations');

    expect(save).toHaveBeenLastCalledWith({
        ...canvas,
        marks: [{ ...initialMarkup.marks[0], text: 'Updated' }],
    });
});

it('pinches to zoom, resets the viewport, and does not create a mark', async () => {
    const save = jest.fn();
    await render(<PhotoAnnotator source={source} canvas={canvas} onSave={save} />);
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    const twoFingers = (a: [number, number], b: [number, number]) => ({
        nativeEvent: {
            target: 1,
            locationX: a[0],
            locationY: a[1],
            touches: [
                { target: 1, locationX: a[0], locationY: a[1] },
                { target: 1, locationX: b[0], locationY: b[1] },
            ],
        },
    });

    await fireEvent(stage(), 'responderGrant', twoFingers([100, 100], [200, 100]));
    await fireEvent(stage(), 'responderMove', twoFingers([50, 100], [250, 100]));
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeOnTheScreen();
    await fireEvent(stage(), 'responderRelease', twoFingers([50, 100], [250, 100]));
    await press('Zoom out');
    expect(screen.queryByRole('button', { name: 'Zoom out' })).toBeNull();
    await press('Save annotations');
    expect(save).toHaveBeenLastCalledWith(null);
});

it('extends the exported palette with a consumer-defined color', async () => {
    const save = jest.fn();
    const colors = [...annotationColors, { name: 'Purple', value: '#8B5CF6' }];
    await render(<PhotoAnnotator source={source} canvas={canvas} colors={colors} onSave={save} />);
    await fireEvent.layout(stage(), { width: 400, height: 200 });
    await fireEvent.press(screen.getByRole('radio', { name: 'Purple' }));
    await draw([40, 50], [100, 80]);
    await press('Save annotations');

    expect(save).toHaveBeenLastCalledWith({
        ...canvas,
        marks: [
            {
                kind: 'circle',
                color: '#8B5CF6',
                from: { x: 80, y: 100 },
                to: { x: 200, y: 160 },
            },
        ],
    });
});
