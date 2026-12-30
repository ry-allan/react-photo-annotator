import type { Mark } from '../index.js';

const keys = new WeakMap<Mark, number>();
let next = 0;

export function markKeys(marks: readonly Mark[]): readonly number[] {
    return marks.map((mark) => {
        let key = keys.get(mark);
        if (key === undefined) {
            key = next++;
            keys.set(mark, key);
        }
        return key;
    });
}
