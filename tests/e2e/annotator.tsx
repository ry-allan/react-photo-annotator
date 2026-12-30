import {
    annotationColors,
    Circle,
    MarkupOverlay,
    PhotoAnnotator,
    useMarkupOverlay,
} from 'react-photo-annotator/web';
import { defineShape, type Markup } from 'react-photo-annotator';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

const photo =
    'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="800" height="400"%3E%3Crect width="800" height="400" fill="lightgray"/%3E%3C/svg%3E';

const shapes = [
    defineShape({
        name: 'triangle',
        label: 'Triangle',
        outline: ({ from, to }) => [
            { x: (from.x + to.x) / 2, y: from.y },
            { x: to.x, y: to.y },
            { x: from.x, y: to.y },
        ],
    }),
];

const example = new URLSearchParams(window.location.search).has('example');
const customPalette = new URLSearchParams(window.location.search).has('palette');
const colors = [...annotationColors, { name: 'Purple', value: '#8B5CF6' }];
const exampleMarkup: Markup = {
    width: 800,
    height: 400,
    marks: [
        {
            kind: 'draw',
            color: '#E5322D',
            points: [
                { x: 70, y: 300 },
                { x: 140, y: 255 },
                { x: 220, y: 290 },
                { x: 300, y: 245 },
            ],
        },
        {
            kind: 'arrow',
            color: '#1F7AE0',
            from: { x: 390, y: 300 },
            to: { x: 520, y: 190 },
        },
        {
            kind: 'circle',
            color: '#E5322D',
            from: { x: 70, y: 60 },
            to: { x: 270, y: 190 },
        },
        {
            kind: 'label',
            color: '#111111',
            at: { x: 330, y: 100 },
            text: 'Check seal',
            size: 48,
        },
        {
            kind: 'shape',
            shape: 'triangle',
            color: '#23A455',
            from: { x: 580, y: 55 },
            to: { x: 740, y: 190 },
        },
    ],
};

function Highlight() {
    const { canvas, stroke } = useMarkupOverlay();
    return (
        <rect
            aria-label="Custom highlight"
            x={10}
            y={20}
            width={canvas.width / 4}
            height={canvas.height / 4}
            strokeWidth={stroke}
            fill="#FFCC1A"
        />
    );
}

function Example() {
    const [saved, setSaved] = useState<Markup | null | undefined>(
        example ? exampleMarkup : undefined,
    );
    const [custom, setCustom] = useState(false);
    const [overlay, setOverlay] = useState(false);
    return (
        <>
            {!example && (
                <>
                    <button type="button" onClick={() => setCustom(true)}>
                        Use custom toolbar
                    </button>
                    <button type="button" onClick={() => setOverlay(true)}>
                        Show overlay
                    </button>
                </>
            )}
            <PhotoAnnotator
                className={example ? 'photo-annotator-example' : undefined}
                source={photo}
                canvas={{ width: 800, height: 400 }}
                initialMarkup={example ? exampleMarkup : undefined}
                colors={customPalette ? colors : undefined}
                onSave={setSaved}
                shapes={shapes}
                renderControls={
                    custom
                        ? ({ save }) => (
                              <>
                                  <input aria-label="Inspection note" defaultValue="Seal" />
                                  <button type="button" onClick={save}>
                                      Save annotations
                                  </button>
                              </>
                          )
                        : undefined
                }
                renderMark={
                    overlay
                        ? () => (
                              <rect
                                  aria-label="Custom rendered mark"
                                  x={20}
                                  y={20}
                                  width={40}
                                  height={40}
                              />
                          )
                        : undefined
                }
                style={{ width: example ? 800 : 400 }}
            />
            {overlay && (
                <div style={{ position: 'relative', width: 400, height: 200 }}>
                    <img
                        src={photo}
                        alt="Read-only preview"
                        style={{ width: '100%', display: 'block' }}
                    />
                    <MarkupOverlay width={800} height={400}>
                        <Circle from={{ x: 10, y: 20 }} to={{ x: 40, y: 60 }} color="#E5322D" />
                        <Highlight />
                    </MarkupOverlay>
                </div>
            )}
            {!example && <output aria-label="Saved annotations">{JSON.stringify(saved)}</output>}
        </>
    );
}

createRoot(document.getElementById('root')!).render(<Example />);
