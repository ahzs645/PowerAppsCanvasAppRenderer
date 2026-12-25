// The two .mjs files here are exact copies from the Lifecycler project (powerapp/scripts/lib). Its check-project.mjs compares them.
export type Expression =
    | { type: 'literal'; value: string | number | boolean | null; s?: number; e?: number }
    | { type: 'call'; name: string; args: Expression[] }
    | { type: 'index'; target: Expression; key: Expression; safe: boolean };
export function parseExpression(source: string): Expression;
export function textParts(value: string): ({ text: string } | { expression: string; at: number; whole?: boolean })[];
