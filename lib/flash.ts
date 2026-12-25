/** What the home screen should say once, after another screen saved something. */
export interface Flash { text: string; undo: string[] }
let next: Flash | null = null;
export const setFlash = (f: Flash) => { next = f; };
export const takeFlash = () => { const f = next; next = null; return f; };
