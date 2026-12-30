import { useMemo, useState } from 'react';

import {
    settle,
    type CanvasSize,
    type Mark,
    type AnnotationTool,
    type ShapeTool,
    type Markup,
    type Point,
} from '../index.js';
import { noShapes } from './shapes.js';
import { drawingTools, markTool } from '../tools/builtins.js';
import {
    beginGesture,
    completeGesture,
    finishedMarks,
    visibleMarks,
    type LabelDraft,
    type MarkDrag,
} from './gestures.js';
import { usePhotoViewport, type PhotoMarkupViewport, type StageProps } from './viewport.js';

export type { PhotoMarkupViewport } from './viewport.js';
export type MarkupFeedback = 'hold' | 'select' | 'change' | 'clear';

export type PhotoMarkupEditorOptions = {
    canvas?: CanvasSize | null;
    /** Seed a new editing session. Remount the editor when switching images. */
    initialMarkup?: Markup | null;
    initialTool?: AnnotationTool;
    shapes?: readonly ShapeTool[];
    initialColor?: string;
    onFeedback?: (event: MarkupFeedback) => void;
    onTouchStart?: () => void;
};

export type PhotoMarkupEditor = {
    stageProps: StageProps;
    shapes: readonly ShapeTool[];
    tools: readonly { tool: AnnotationTool; label: string }[];
    viewport: PhotoMarkupViewport;
    /** Includes the mark currently being drawn, moved, or typed. */
    preview: Markup | null;
    zoomed: boolean;
    resetZoom: () => void;
    hasMarks: boolean;
    selected: number | null;
    chosen: Mark | undefined;
    tool: AnnotationTool;
    activeColor: string;
    canUndo: boolean;
    chooseTool: (kind: AnnotationTool) => void;
    chooseColor: (color: string) => void;
    undo: () => void;
    clear: () => void;
    remove: () => void;
    labelText: string | null;
    setLabelText: (text: string) => void;
    keepLabel: () => void;
    /** Finalizes any label being typed. Returns null for an empty drawing. */
    finishMarkup: () => Markup | null;
};

/** Connect the stage props to a photo frame and use the actions to build its toolbar. */
export function usePhotoMarkupEditor({
    canvas: dimensions,
    initialMarkup,
    initialTool = 'circle',
    shapes = noShapes,
    initialColor = '#E5322D',
    onFeedback,
    onTouchStart,
}: PhotoMarkupEditorOptions): PhotoMarkupEditor {
    const canvas = dimensions ?? initialMarkup;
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
    const [typing, setTyping] = useState<LabelDraft | null>(null);
    /** The mark being moved, or reshaped by its dot. */
    const [drag, setDrag] = useState<MarkDrag | null>(null);

    function change(next: Mark[]) {
        setPast([...past, marks]);
        setMarks(next);
    }

    function undo() {
        setSelected(null);
        if (typing) return setTyping(null);
        const previous = past.at(-1);
        if (!previous) return;
        setMarks(previous);
        setPast(past.slice(0, -1));
    }

    function keepLabel() {
        if (!typing) return;
        if (typing.index !== null || typing.mark.text.trim()) change(finishedMarks(marks, typing));
        setTyping(null);
    }

    function start(at: Point) {
        if (!canvas) return;
        const result = beginGesture({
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
        });
        if (result.feedback) onFeedback?.(result.feedback);
        setTyping(result.typing);
        setSelected(result.selected);
        setDrag(result.drag);
        setCurrent(result.current);
    }

    function move(at: Point) {
        if (typing) setTyping({ ...typing, mark: { ...typing.mark, at } });
        setDrag((held) => held && { ...held, to: at });
        setCurrent((mark) =>
            mark ? (definitions.get(markTool(mark))?.advance(mark, at) ?? mark) : null,
        );
    }

    function finish() {
        if (!canvas) return;
        const result = completeGesture({
            canvas,
            marks,
            selected,
            drag,
            current,
            reach,
            shapes,
        });
        if (result.marks !== marks) change(result.marks);
        if (result.feedback) onFeedback?.(result.feedback);
        if (result.typing) setTyping(result.typing);
        setSelected(result.selected);
        setDrag(null);
        setCurrent(null);
    }

    function restore(before: { typing: LabelDraft | null; selected: number | null }) {
        setCurrent(null);
        setDrag(null);
        setTyping(before.typing);
        setSelected(before.selected);
    }

    const { stageProps, viewport, zoomed, resetZoom } = usePhotoViewport({
        canvas,
        typing,
        selected,
        onFeedback,
        onTouchStart,
        start,
        move,
        finish,
        onPinchStart: restore,
        onCancel: restore,
    });
    const reach = 20 / viewport.scale;

    function remove() {
        if (selected === null) return;
        change(marks.toSpliced(selected, 1));
        setSelected(null);
    }

    function clear() {
        setTyping(null);
        setSelected(null);
        if (marks.length) change([]);
        onFeedback?.('clear');
    }

    function chooseTool(next: AnnotationTool) {
        keepLabel();
        setSelected(null);
        setTool(next);
    }

    function chooseColor(next: string) {
        setColor(next);
        if (typing) setTyping({ ...typing, mark: { ...typing.mark, color: next } });
        if (selected !== null) change(marks.with(selected, { ...marks[selected], color: next }));
    }

    const chosen = selected === null ? undefined : marks[selected];
    const activeColor = typing?.mark.color ?? chosen?.color ?? color;
    const shown = visibleMarks({ marks, drag, typing, current, canvas });
    const canUndo = past.length > 0 || !!typing;

    return {
        stageProps,
        shapes,
        tools,
        viewport,
        preview: canvas ? { ...canvas, marks: shown } : null,
        zoomed,
        resetZoom,
        hasMarks: marks.length > 0,
        selected,
        chosen,
        tool,
        activeColor,
        canUndo,
        chooseTool,
        chooseColor,
        undo,
        clear,
        remove,
        labelText: typing?.mark.text ?? null,
        setLabelText: (text: string) => {
            if (typing) setTyping({ ...typing, mark: { ...typing.mark, text } });
        },
        keepLabel,
        finishMarkup: () =>
            canvas ? settle({ ...canvas, marks: finishedMarks(marks, typing) }) : null,
    };
}
