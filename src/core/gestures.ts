import { handleOf, markAt, moveMark, reshape, tidy } from '../index.js';
import type { AnnotationTool, CanvasSize, Mark, Point } from '../index.js';
import type { ToolDefinition } from '../tools/definition.js';
import type { ShapeTool } from './shapes.js';

export type LabelDraft = {
    index: number | null;
    mark: Mark<'label'>;
    /** Where it was to begin with. */
    centre: Point;
};

export type MarkDrag = {
    index: number;
    stretch: boolean;
    again: boolean;
    from: Point;
    to: Point;
};

type Completion = {
    marks: Mark[];
    selected: number | null;
    typing?: LabelDraft;
    feedback?: 'select' | 'change';
};

type Gesture = {
    canvas: CanvasSize;
    marks: Mark[];
    selected: number | null;
    drag: MarkDrag | null;
    current: Mark | null;
    reach: number;
    shapes: readonly ShapeTool[];
};

type Start = {
    at: Point;
    canvas: CanvasSize;
    typing: LabelDraft | null;
    selected: number | null;
    marks: Mark[];
    tool: AnnotationTool;
    color: string;
    reach: number;
    shapes: readonly ShapeTool[];
    definitions: ReadonlyMap<AnnotationTool, ToolDefinition>;
};

type Beginning = {
    typing: LabelDraft | null;
    selected: number | null;
    drag: MarkDrag | null;
    current: Mark | null;
    feedback?: 'hold';
};

const near = (a: Point, b: Point, distance: number) => Math.hypot(a.x - b.x, a.y - b.y) < distance;

export function finishedMarks(marks: Mark[], typing: LabelDraft | null): Mark[] {
    if (!typing) return marks;
    const text = typing.mark.text.trim();
    const label = text ? [{ ...typing.mark, text }] : [];
    return typing.index === null
        ? [...marks, ...label]
        : marks.toSpliced(typing.index, 1, ...label);
}

export function beginGesture({
    at,
    canvas,
    typing,
    selected,
    marks,
    tool,
    color,
    reach,
    shapes,
    definitions,
}: Start): Beginning {
    if (typing) {
        return {
            typing: { ...typing, mark: { ...typing.mark, at } },
            selected,
            drag: null,
            current: null,
        };
    }

    const handle = selected === null ? null : handleOf(marks[selected], canvas);
    if (selected !== null && handle && near(at, handle, reach)) {
        return {
            typing: null,
            selected,
            drag: { index: selected, stretch: true, again: false, from: at, to: at },
            current: null,
            feedback: 'hold',
        };
    }

    const index = markAt(at, marks, selected, reach, canvas, shapes);
    if (index !== null && (tool !== 'draw' || index === selected)) {
        return {
            typing: null,
            selected: index,
            drag: { index, stretch: false, again: index === selected, from: at, to: at },
            current: null,
            feedback: 'hold',
        };
    }

    return {
        typing: null,
        selected,
        drag: null,
        current: definitions.get(tool)?.begin({ at, color, canvas }) ?? null,
    };
}

export function draggedMark(drag: MarkDrag, marks: Mark[], canvas: CanvasSize): Mark {
    const mark = marks[drag.index];
    return (drag.stretch ? reshape : moveMark)(mark, drag.from, drag.to, canvas);
}

export function visibleMarks({
    marks,
    drag,
    typing,
    current,
    canvas,
}: {
    marks: Mark[];
    drag: MarkDrag | null;
    typing: LabelDraft | null;
    current: Mark | null;
    canvas: CanvasSize | null | undefined;
}): Mark[] {
    if (drag && canvas) return marks.with(drag.index, draggedMark(drag, marks, canvas));
    if (typing) {
        return typing.index === null
            ? [...marks, typing.mark]
            : marks.with(typing.index, typing.mark);
    }
    return current && current.kind !== 'label' ? [...marks, current] : marks;
}

export function completeGesture({
    canvas,
    marks,
    selected,
    drag,
    current,
    reach,
    shapes,
}: Gesture): Completion {
    if (drag) {
        const mark = marks[drag.index];
        if (!near(drag.from, drag.to, reach / 4)) {
            return {
                marks: marks.with(drag.index, draggedMark(drag, marks, canvas)),
                selected,
                feedback: 'change',
            };
        }
        if (drag.again && mark.kind === 'label') {
            return {
                marks,
                selected: null,
                typing: { index: drag.index, mark, centre: mark.at },
            };
        }
        return { marks, selected };
    }

    if (current?.kind === 'label') {
        return {
            marks,
            selected: null,
            typing:
                selected === null ? { index: null, mark: current, centre: current.at } : undefined,
        };
    }

    if (current) {
        const [from, to] =
            current.kind === 'draw'
                ? [current.points[0], current.points[current.points.length - 1]]
                : [current.from, current.to];
        const tap =
            near(from, to, reach / 2) &&
            (current.kind !== 'draw' || current.points.every((at) => near(from, at, reach / 2)));
        const index = tap ? markAt(from, marks, null, reach, canvas, shapes) : null;
        if (index !== null) return { marks, selected: index, feedback: 'select' };

        const add = !tap || (current.kind === 'draw' && selected === null);
        return {
            marks: add
                ? [
                      ...marks,
                      current.kind === 'draw'
                          ? tidy(current.color, current.points, canvas)
                          : current,
                  ]
                : marks,
            selected: null,
            feedback: add ? 'change' : undefined,
        };
    }

    return { marks, selected: null };
}
