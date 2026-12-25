import React from 'react';
import './project.css';
import type { Project, Ref } from '../../project/project';
import type { Edit } from '../../project/edit';
import type { Row } from '../../flows/run';
import { DataTab } from './DataTab';
import { FlowsTab } from './FlowsTab';
import { ConnectionsTab, ProblemsTab } from './ConnectionsTab';
import { ChangesTab } from './ChangesTab';

export interface AppliedEdit { edit: Edit; names: string[]; before: Map<string, string> }
export interface PanelHost {
    project: Project;
    title: string;
    /** The rows the app has now. */
    rows: (list: string) => Row[];
    /** Puts rows a flow made into the app's data. */
    putRows: (rows: Record<string, Row[]>) => void;
    /** Starts the app again on the data it has. */
    runAgain: () => void;
    /** Shows a control in the app. */
    showControl: (screen: string, control: string) => void;
    /** Whether the files can be changed: not for a package. */
    editable: boolean;
    apply: (edit: Edit, names: string[]) => void;
    undo: () => void;
    edits: AppliedEdit[];
    /** The files as they were opened. */
    opened: Map<string, string>;
    saved: () => void;
}
export type Go = (ref: Ref, tab?: Tab) => void;
export type Tab = 'data' | 'flows' | 'connections' | 'problems' | 'changes';
const TABS: [Tab, string][] = [['data', 'Data'], ['flows', 'Flows'], ['connections', 'Connections'], ['problems', 'Problems'], ['changes', 'Changes']];

export const ProjectPanel: React.FC<{ host: PanelHost; picking: boolean; setPicking: (on: boolean) => void; picked: { screen: string; control: string } | null; wide: boolean; setWide: (on: boolean) => void; onClose: () => void }> = ({ host, picking, setPicking, picked, wide, setWide, onClose }) => {
    const { project } = host;
    const [tab, setTab] = React.useState<Tab>('data');
    const [list, setList] = React.useState<{ list: string; column?: string } | null>(null);
    const [flow, setFlow] = React.useState<string | null>(null);
    const [trail, setTrail] = React.useState<Ref[]>([]); // what Connections shows, last one first in view
    const go: Go = React.useCallback((ref, to) => {
        if (to === 'data' && (ref.kind === 'list' || ref.kind === 'column')) { setList({ list: ref.list, ...(ref.kind === 'column' ? { column: ref.column } : {}) }); setTab('data'); }
        else if (to === 'flows' && ref.kind === 'flow') { setFlow(ref.flow); setTab('flows'); }
        else { setTrail(t => [...t.filter(r => JSON.stringify(r) !== JSON.stringify(ref)).slice(-19), ref]); setTab('connections'); }
    }, []);
    // A control that was clicked in the app.
    const [lastPicked, setLastPicked] = React.useState(picked);
    if (picked !== lastPicked) {
        setLastPicked(picked);
        if (picked) { setTrail(t => [...t.slice(-19), { kind: 'control', ...picked }]); setTab('connections'); }
    }
    const wrong = project.problems.filter(p => p.level === 'wrong').length;
    const body = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => { body.current?.scrollTo(0, 0); }, [tab, list, flow, trail]);
    return (
        <aside className="pj" aria-label="Project" style={{ flex: '1 1 0' }}>
            <div className="pj-head">
                <strong>Project</strong><span className="dim small">{project.lists.length} lists, {project.flows.length} flows</span>
                <button className="btn" style={{ marginLeft: 'auto' }} onClick={() => setWide(!wide)}>{wide ? 'Narrower' : 'Wider'}</button>
                <button className="btn" aria-label="Close project" onClick={onClose}>×</button>
            </div>
            <div className="pj-tabs" role="tablist" aria-label="Parts of the project">
                {TABS.map(([id, name]) => (
                    <button key={id} role="tab" id={`pj-tab-${id}`} aria-selected={tab === id} aria-controls="pj-body" onClick={() => setTab(id)}>
                        {name}{id === 'problems' && wrong > 0 ? <span className="flag"> {wrong}</span> : id === 'changes' && host.edits.length ? <span className="warn"> {host.edits.length}</span> : null}
                    </button>
                ))}
            </div>
            <div className="pj-body" role="tabpanel" id="pj-body" aria-labelledby={`pj-tab-${tab}`} ref={body}>
                {tab === 'data' && <DataTab host={host} go={go} wide={wide} chosen={list} choose={setList} />}
                {tab === 'flows' && <FlowsTab host={host} go={go} chosen={flow} choose={setFlow} />}
                {tab === 'connections' && <ConnectionsTab host={host} go={go} shown={trail[trail.length - 1] ?? null} back={trail.length > 1 ? () => setTrail(t => t.slice(0, -1)) : undefined} picking={picking} setPicking={setPicking} />}
                {tab === 'problems' && <ProblemsTab host={host} go={go} />}
                {tab === 'changes' && <ChangesTab host={host} />}
            </div>
        </aside>
    );
};
