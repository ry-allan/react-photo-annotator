import { useRef, useState } from 'react';
import type { GestureResponderEvent, ViewProps } from 'react-native';
import { fill, MAX_ZOOM, pinch, place } from '../index.js';
import type { CanvasSize, Point, Zoom } from '../index.js';
import type { LabelDraft } from './gestures.js';

export type StageProps = Required<
    Pick<
        ViewProps,
        | 'onLayout'
        | 'onStartShouldSetResponder'
        | 'onResponderTerminationRequest'
        | 'onResponderGrant'
        | 'onResponderMove'
        | 'onResponderRelease'
        | 'onResponderTerminate'
    >
>;

export type PhotoMarkupViewport = {
    left: number;
    top: number;
    /** Ratio of displayed size to original image size. Zero until the frame is measured. */
    scale: number;
    zoom: number;
    viewBox: string | undefined;
};

type Snapshot = { typing: LabelDraft | null; selected: number | null };

type ViewportOptions = {
    canvas: CanvasSize | null | undefined;
    typing: LabelDraft | null;
    selected: number | null;
    onFeedback?: (event: 'select') => void;
    onTouchStart?: () => void;
    start: (at: Point) => void;
    move: (at: Point) => void;
    finish: () => void;
    onPinchStart: (before: Snapshot) => void;
    onCancel: (before: Snapshot) => void;
};

export function usePhotoViewport({
    canvas,
    typing,
    selected,
    onFeedback,
    onTouchStart,
    start,
    move,
    finish,
    onPinchStart,
    onCancel,
}: ViewportOptions) {
    const [frame, setFrame] = useState({ width: 0, height: 0 });
    const [view, setView] = useState<Zoom>({ zoom: 1, centre: { x: 0, y: 0 } });
    /** Set while two fingers are zooming, until both have lifted. */
    const zooming = useRef<{ span: number; zoom: number; under: Point } | null>(null);
    /** What the first finger may have disturbed before the second one landed. */
    const before = useRef<Snapshot>({ typing, selected });

    // The keyboard leaves little room, so a photo being labelled fills it, around the label.
    const least = typing && canvas && frame.width && frame.height ? fill(frame, canvas) : 1;
    const shownView = typing && view.zoom < least ? { zoom: least, centre: typing.centre } : view;
    const {
        scale,
        left,
        top: above,
    } = canvas ? place(frame, canvas, shownView) : { scale: 0, left: 0, top: 0 };

    function point({ nativeEvent }: GestureResponderEvent, { width, height }: CanvasSize): Point {
        const within = (value: number, limit: number) =>
            Math.max(0, Math.min(value / scale, limit));
        return {
            x: within(nativeEvent.locationX - left, width),
            y: within(nativeEvent.locationY - above, height),
        };
    }

    function zoom({ nativeEvent: { target, touches } }: GestureResponderEvent) {
        const [a, b] = touches.filter((touch) => touch.target === target);
        if (!canvas || !b) return false;
        const span = Math.max(1, Math.hypot(a.locationX - b.locationX, a.locationY - b.locationY));
        const middle = {
            x: (a.locationX + b.locationX) / 2,
            y: (a.locationY + b.locationY) / 2,
        };
        if (!zooming.current) {
            zooming.current = {
                span,
                zoom: shownView.zoom,
                under: {
                    x: (middle.x - left) / scale,
                    y: (middle.y - above) / scale,
                },
            };
            onPinchStart(before.current);
        }
        const { span: first, zoom: from, under } = zooming.current;
        const next = pinch(frame, canvas, Math.max(least, (from * span) / first), under, middle);
        if (next.zoom !== view.zoom && (next.zoom === 1 || next.zoom === MAX_ZOOM))
            onFeedback?.('select');
        setView(next);
        return true;
    }

    function touched(event: GestureResponderEvent) {
        if (!canvas || !scale) return;
        onTouchStart?.();
        const { target, touches, locationX, locationY } = event.nativeEvent;
        before.current = { typing, selected };
        if (touches.filter((touch) => touch.target === target).length > 1) return zoom(event);
        // Beside the photo there is nothing to mark, but a finger just off its edge still counts.
        const outside = Math.max(
            left - locationX,
            above - locationY,
            locationX - left - canvas.width * scale,
            locationY - above - canvas.height * scale,
        );
        if (outside < 20) start(point(event, canvas));
    }

    function moved(event: GestureResponderEvent) {
        if (!canvas || !scale) return;
        if (!zoom(event) && !zooming.current) move(point(event, canvas));
    }

    const stageProps = {
        onStartShouldSetResponder: () => !!scale,
        onResponderTerminationRequest: () => false,
        onResponderGrant: touched,
        onResponderMove: moved,
        onResponderRelease: () => {
            if (zooming.current) zooming.current = null;
            else finish();
        },
        onResponderTerminate: () => {
            zooming.current = null;
            onCancel(before.current);
        },
        onLayout: ({ nativeEvent: { layout } }) =>
            setFrame({ width: layout.width, height: layout.height }),
    } satisfies StageProps;

    return {
        stageProps,
        viewport: {
            left,
            top: above,
            scale,
            zoom: shownView.zoom,
            viewBox: scale
                ? `${-left / scale} ${-above / scale} ${frame.width / scale} ${frame.height / scale}`
                : undefined,
        },
        zoomed: view.zoom > 1,
        resetZoom: () => setView({ ...view, zoom: 1 }),
    };
}
