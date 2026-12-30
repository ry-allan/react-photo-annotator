import { useMemo, useRef, useState } from 'react';
import {
    handleOf,
    markAt,
    moveMark,
    reshape,
    tidy,
    type CanvasSize,
    type Mark,
    type AnnotationTool,
    type ShapeTool,
    type Markup,
    type Point,
} from '../index.js';
import { noShapes } from '../core/shapes.js';
import { drawingTools, markTool } from '../tools/builtins.js';
import { annotationColors } from '../core/palette.js';

type Label = Mark<'label'>;
const near = (a: Point, b: Point, distance: number) => Math.hypot(a.x - b.x, a.y - b.y) < distance;

export type WebPhotoMarkupEditorOptions = {
    canvas: CanvasSize | null;
    initialMarkup?: Markup | null;
    initialTool?: AnnotationTool;
    shapes?: readonly ShapeTool[];
    initialColor?: string;
};

export function useWebPhotoMarkupEditor({
    canvas,
    initialMarkup,
    initialTool = 'circle',
    shapes = noShapes,
    initialColor = annotationColors[0].value,
}: WebPhotoMarkupEditorOptions) {
    const definitions = useMemo(() => drawingTools(shapes), [shapes]);
    const tools = useMemo(
        () =>
            Array.from(definitions.values(), ({ tool, label }) => ({
                tool,
                label,
            })),
        [definitions],
    );
    const [tool, setTool] = useState(initialTool);
    const [color, setColor] = useState(initialColor);
    const [marks, setMarks] = useState<Mark[]>(initialMarkup?.marks ?? []);
    const [past, setPast] = useState<Mark[][]>([]);
    const [selected, setSelected] = useState<number | null>(null);
    /** The mark being drawn. */
    const [current, setCurrent] = useState<Mark | null>(null);
    /** The label being typed. An index means it replaces that mark. */
    const [typing, setTyping] = useState<{
        index: number | null;
        mark: Label;
    } | null>(null);
    /** The mark being moved, or reshaped by its dot. */
    const [drag, setDrag] = useState<{
        index: number;
        stretch: boolean;
        again: boolean;
        from: Point;
        to: Point;
    } | null>(null);

    const before = useRef({ typing, selected });
    const chosen = selected === null ? undefined : marks[selected];

    function change(next: Mark[]) {
        setPast([...past, marks]);
        setMarks(next);
    }

    /** Everything so far, including a label that is still being typed. */
    function finished() {
        if (!typing) {
            return marks;
        }

        const text = typing.mark.text.trim();
        const label = text ? [{ ...typing.mark, text }] : [];

        return typing.index === null
            ? [...marks, ...label]
            : marks.toSpliced(typing.index, 1, ...label);
    }

    function keepLabel() {
        if (!typing) {
            return;
        }

        if (typing.index !== null || typing.mark.text.trim()) {
            change(finished());
        }

        setTyping(null);
    }

    function dragged({ index, stretch, from, to }: NonNullable<typeof drag>) {
        return canvas
            ? (stretch ? reshape : moveMark)(marks[index], from, to, canvas)
            : marks[index];
    }

    function start(at: Point, reach: number) {
        if (!canvas) {
            return;
        }

        before.current = { typing, selected };
        // While typing, clicking the photo moves the label.
        if (typing) {
            return setTyping({ ...typing, mark: { ...typing.mark, at } });
        }

        const handle = chosen && handleOf(chosen, canvas);

        if (selected !== null && handle && near(at, handle, reach)) {
            return setDrag({
                index: selected,
                stretch: true,
                again: false,
                from: at,
                to: at,
            });
        }

        const index = markAt(at, marks, selected, reach, canvas, shapes);

        // Drawing across other marks must stay possible, so there only a click or a selected mark is picked up.
        if (index !== null && (tool !== 'draw' || index === selected)) {
            setSelected(index);

            return setDrag({
                index,
                stretch: false,
                again: index === selected,
                from: at,
                to: at,
            });
        }

        setCurrent(definitions.get(tool)?.begin({ at, color, canvas }) ?? null);
    }

    function move(at: Point) {
        setTyping((held) => held && { ...held, mark: { ...held.mark, at } });
        setDrag((held) => held && { ...held, to: at });
        setCurrent((mark) =>
            mark ? (definitions.get(markTool(mark))?.advance(mark, at) ?? mark) : null,
        );
    }

    function finishDrag(held: NonNullable<typeof drag>, reach: number) {
        const mark = marks[held.index];

        if (!near(held.from, held.to, reach / 4)) {
            change(marks.with(held.index, dragged(held)));
        } else if (held.again && mark.kind === 'label') {
            setSelected(null);
            setTyping({ index: held.index, mark });
        }

        setDrag(null);
    }

    function finish(reach: number) {
        if (!canvas) {
            return;
        }

        if (drag) {
            return finishDrag(drag, reach);
        }

        setCurrent(null);

        if (!current) {
            return;
        }

        if (current.kind === 'label') {
            if (selected === null) {
                setTyping({ index: null, mark: current });
            }

            return setSelected(null);
        }

        const points = current.kind === 'draw' ? current.points : [current.from, current.to];
        const click = points.every((at) => near(points[0], at, reach / 2));
        const index = click ? markAt(points[0], marks, null, reach, canvas, shapes) : null;

        // A click leaves a dot when drawing, unless it was only to let go of a mark.
        if (index === null && (!click || (current.kind === 'draw' && selected === null))) {
            change([
                ...marks,
                current.kind === 'draw' ? tidy(current.color, current.points, canvas) : current,
            ]);
        }

        setSelected(index);
    }

    function cancel() {
        setCurrent(null);
        setDrag(null);
        setTyping(before.current.typing);
        setSelected(before.current.selected);
    }

    /** The marks as they are at this moment, part way through a change or not. */
    function shown() {
        if (drag) {
            return marks.with(drag.index, dragged(drag));
        }

        if (typing) {
            return typing.index === null
                ? [...marks, typing.mark]
                : marks.with(typing.index, typing.mark);
        }

        return current && current.kind !== 'label' ? [...marks, current] : marks;
    }

    return {
        shapes,
        tools,
        tool,
        color: typing?.mark.color ?? chosen?.color ?? color,
        typing,
        chosen,
        shown: shown(),
        selected,
        changed: past.length > 0 || typing !== null,
        start,
        move,
        finish,
        cancel,
        finished,
        keepLabel,
        type: (text: string) => typing && setTyping({ ...typing, mark: { ...typing.mark, text } }),
        undo: () => {
            setSelected(null);

            if (typing) {
                return setTyping(null);
            }

            setMarks(past.at(-1) ?? marks);
            setPast(past.slice(0, -1));
        },
        /** The picked mark, or all of them. */
        remove: () => {
            if (marks.length) {
                change(selected === null ? [] : marks.toSpliced(selected, 1));
            }
            setTyping(null);
            setCurrent(null);
            setDrag(null);
            setSelected(null);
        },
        chooseTool: (next: AnnotationTool) => {
            keepLabel();
            setSelected(null);
            setTool(next);
        },
        chooseColor: (next: string) => {
            setColor(next);

            if (typing) {
                setTyping({ ...typing, mark: { ...typing.mark, color: next } });
            } else if (selected !== null) {
                change(marks.with(selected, { ...marks[selected], color: next }));
            }
        },
    };
}

export type WebPhotoMarkupEditor = ReturnType<typeof useWebPhotoMarkupEditor>;
