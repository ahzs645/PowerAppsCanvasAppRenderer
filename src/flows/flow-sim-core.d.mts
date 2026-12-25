// The two .mjs files here are exact copies from the Lifecycler project (powerapp/scripts/lib). Its check-project.mjs compares them.
export interface ColumnDefinition { internalName: string; type: string; powerFxType: string; required?: boolean; [key: string]: unknown }
export interface ListDefinition { list: { title: string }; columns: ColumnDefinition[]; byName: Map<string, ColumnDefinition> }
export interface FlowFile { name: string; path: string; content: string }
export class FakeSharePoint {
    constructor(definitions: Map<string, ListDefinition>);
    definitions: Map<string, ListDefinition>;
    lists: Map<string, { rows: Record<string, unknown>[]; nextId: number }>;
    files: Map<string, FlowFile>;
    outbox: { to: string; subject: string; body: string }[];
    calls: Record<string, number>;
    call(operation: string, parameters: Record<string, unknown>): unknown;
    rows(title: string): Record<string, unknown>[];
    dropFile(name: string, content: string, folder?: string): unknown;
}
export interface FlowStep { name: string; type: string; path: string[]; status: string; outputs?: unknown; message?: string }
export interface FlowResult { triggered: boolean; status: string; message: string; actions?: number; outputs?: Record<string, unknown> }
export function runFlow(flow: unknown, options: { trigger: unknown; sharepoint: FakeSharePoint; now?: string; onStep?: (step: FlowStep) => void }): FlowResult;
