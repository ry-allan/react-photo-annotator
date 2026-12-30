import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { settle, type CanvasSize, type Markup } from '../index.js';
import { annotationColors, type AnnotationColor } from '../core/palette.js';
import { PhotoAnnotatorCanvas, type PhotoAnnotatorCanvasProps } from './canvas.js';
import {
    useWebPhotoMarkupEditor,
    type WebPhotoMarkupEditor,
    type WebPhotoMarkupEditorOptions,
} from './editor.js';

export type PhotoAnnotatorControls = {
    editor: WebPhotoMarkupEditor;
    save: () => void;
};

export type PhotoAnnotatorProps = Omit<WebPhotoMarkupEditorOptions, 'canvas'> & {
    source: string;
    canvas: CanvasSize;
    colors?: readonly AnnotationColor[];
    onSave: (markup: Markup | null) => void;
    renderControls?: (controls: PhotoAnnotatorControls) => ReactNode;
    renderMark?: PhotoAnnotatorCanvasProps['renderMark'];
    className?: string;
    style?: CSSProperties;
};

/** A browser drawing surface and toolbar. Use a React key when changing photos. */
export function PhotoAnnotator({
    source,
    canvas,
    onSave,
    colors = annotationColors,
    initialColor = colors[0]?.value,
    renderControls,
    renderMark,
    className,
    style,
    ...options
}: PhotoAnnotatorProps) {
    const editor = useWebPhotoMarkupEditor({
        ...options,
        canvas,
        initialColor,
    });
    const save = () => onSave(settle({ ...canvas, marks: editor.finished() }));
    return (
        <div
            className={className}
            style={style}
            onKeyDown={(event: KeyboardEvent) => {
                const target = event.target;
                if (
                    editor.typing ||
                    event.defaultPrevented ||
                    (target instanceof HTMLElement &&
                        (target.isContentEditable ||
                            target.closest('input, textarea, select, [role="textbox"]')))
                )
                    return;
                if (editor.chosen && ['Delete', 'Backspace'].includes(event.key)) {
                    event.preventDefault();
                    editor.remove();
                } else if (
                    editor.changed &&
                    (event.ctrlKey || event.metaKey) &&
                    event.key === 'z'
                ) {
                    event.preventDefault();
                    editor.undo();
                }
            }}
        >
            <PhotoAnnotatorCanvas
                source={source}
                canvas={canvas}
                editor={editor}
                renderMark={renderMark}
                style={{ width: '100%' }}
            />
            {renderControls ? (
                renderControls({ editor, save })
            ) : (
                <Controls editor={editor} save={save} colors={colors} />
            )}
        </div>
    );
}

const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6 };

function Controls({
    editor,
    save,
    colors,
}: PhotoAnnotatorControls & { colors: readonly AnnotationColor[] }) {
    return (
        <div style={{ display: 'grid', gap: 8, paddingBlock: 8 }}>
            {editor.typing && (
                <div style={row}>
                    <input
                        aria-label="Label text"
                        placeholder="Type a label"
                        maxLength={60}
                        value={editor.typing.mark.text}
                        onChange={(event) => editor.type(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                editor.keepLabel();
                            }
                        }}
                    />
                    <button type="button" onClick={editor.keepLabel}>
                        Add label
                    </button>
                </div>
            )}
            <div role="group" aria-label="Tool" style={row}>
                {editor.tools.map(({ tool: kind, label }) => (
                    <button
                        key={kind}
                        type="button"
                        aria-pressed={kind === editor.tool}
                        onClick={() => editor.chooseTool(kind)}
                    >
                        {label}
                    </button>
                ))}
            </div>
            <div role="group" aria-label="Color" style={row}>
                {colors.map(({ name, value }) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={value === editor.color}
                        onClick={() => editor.chooseColor(value)}
                    >
                        <span
                            aria-hidden="true"
                            style={{
                                display: 'inline-block',
                                width: '0.9em',
                                height: '0.9em',
                                border: '1px solid currentColor',
                                background: value,
                                marginInlineEnd: 4,
                            }}
                        />
                        {name}
                    </button>
                ))}
            </div>
            <div style={row}>
                <button type="button" disabled={!editor.changed} onClick={editor.undo}>
                    Undo
                </button>
                {editor.shown.length > 0 && (
                    <button type="button" onClick={editor.remove}>
                        {editor.chosen ? 'Remove selected mark' : 'Clear all'}
                    </button>
                )}
                <button type="button" onClick={save}>
                    Save annotations
                </button>
            </div>
        </div>
    );
}
