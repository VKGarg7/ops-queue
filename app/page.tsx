'use client';

import { memo, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { AssignmentResult, Priority, QueueView, RequestRecord, Skill, UnassignedReason } from '../lib/types.ts';

const priorityLabel = { 1: 'High', 2: 'Medium', 3: 'Low' } as const;
const reasonLabel: Record<UnassignedReason, string> = {
  no_matching_skill: 'No matching skill',
  no_capacity: 'Insufficient capacity',
};
const skillLabel = { api: 'API', ui: 'UI', data: 'Data', security: 'Security' };
const initialForm = { title: '', priority: '2', skill: 'api', effortPoints: '1' };

type Feedback = { type: 'success' | 'error'; text: string };
type RunResponse = QueueView & Omit<AssignmentResult, 'requests'>;

async function getJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? 'Request failed.');
  return body as T;
}

const RequestTable = memo(function RequestTable({ filtered, agents }: { filtered: RequestRecord[]; agents: QueueView['agents'] }) {
  const byId = useMemo(() => new Map(agents.map(agent => [agent.id, agent])), [agents]);
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th scope="col">Request</th><th scope="col">Priority</th><th scope="col">Skill</th><th scope="col">Effort</th><th scope="col">Assignment</th></tr></thead>
        <tbody>
          {filtered.map(r => {
            const agent = r.assignedAgentId === null ? undefined : byId.get(r.assignedAgentId);
            return <tr key={r.id}>
              <td data-label="Request"><strong className="request-title">{r.title}</strong><span className="request-id" title={r.id}>{r.id}</span></td>
              <td data-label="Priority"><span className={`pill priority-${r.priority}`}>P{r.priority} {priorityLabel[r.priority]}</span></td>
              <td data-label="Skill"><span className="skill">{skillLabel[r.skill]}</span></td>
              <td data-label="Effort" className="effort">{r.effortPoints} {r.effortPoints === 1 ? 'pt' : 'pts'}</td>
              <td data-label="Assignment">{agent
                ? <span className="assigned-label"><span className="dot green"/>{agent.name}</span>
                : <><span className="unassigned-label"><span className="dot amber"/>Unassigned</span><span className="reason">{r.unassignedReason ? reasonLabel[r.unassignedReason] : 'Not yet evaluated'}</span></>}
              </td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  );
});

export default function Home() {
  const [queue, setQueue] = useState<QueueView | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'create' | 'assign' | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [lastRun, setLastRun] = useState<Pick<RunResponse, 'assignedCount' | 'unassigned'> | null>(null);
  const [priority, setPriority] = useState('all');
  const [assignment, setAssignment] = useState('all');
  const [form, setForm] = useState(initialForm);

  async function refresh(signal?: AbortSignal) {
    setLoading(true);
    try {
      setQueue(await getJson<QueueView>('/api/requests', { signal }));
    } catch (error) {
      if (!signal?.aborted) setFeedback({ type: 'error', text: (error as Error).message });
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, []);

  const requests = queue?.requests ?? [];
  const agents = queue?.agents ?? [];
  const assignedCount = useMemo(() => requests.reduce((n, r) => n + Number(r.assignedAgentId !== null), 0), [requests]);
  const totalCapacity = agents.reduce((total, a) => total + a.capacityPoints, 0);
  const usedCapacity = agents.reduce((total, a) => total + a.usedCapacity, 0);

  const filtered = useMemo(() => requests.filter(r =>
    (priority === 'all' || r.priority === Number(priority)) &&
    (assignment === 'all' || (assignment === 'assigned' ? r.assignedAgentId !== null : r.assignedAgentId === null))
  ), [requests, priority, assignment]);

  async function createRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy('create');
    setFeedback(null);
    try {
      const next = await getJson<QueueView & { request: RequestRecord }>('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          priority: Number(form.priority) as Priority,
          skill: form.skill as Skill,
          effortPoints: Number(form.effortPoints),
        }),
      });
      setQueue(next);
      setForm(initialForm);
      setFeedback({ type: 'success', text: 'Request created and added to the queue.' });
    } catch (error) {
      setFeedback({ type: 'error', text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function runAssignment() {
    if (busy) return;
    setBusy('assign');
    setFeedback(null);
    try {
      const result = await getJson<RunResponse>('/api/assign', { method: 'POST' });
      setQueue(result);
      setLastRun({ assignedCount: result.assignedCount, unassigned: result.unassigned });
      setFeedback({
        type: 'success',
        text: `${result.assignedCount} newly assigned · ${result.unassignedIds.length} remain unassigned.`,
      });
    } catch (error) {
      setFeedback({ type: 'error', text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="header-inner">
          <div className="brand"><span className="brand-mark" aria-hidden="true"><i/><i/><i/></span><strong>ops<span>queue</span></strong></div>
          <span className="header-label"><span className="live-dot"/>Local workspace</span>
        </div>
      </header>
      <main>
        <section className="page-heading">
          <svg className="waves" viewBox="0 0 900 260" preserveAspectRatio="none" aria-hidden="true">
            {Array.from({ length: 28 }, (_, i) => (
              <path key={i} d={`M0 ${200+i*3} C320 ${220-i*6} 390 ${-130+i*10} 620 ${86+i*3} S860 ${160-i*8} 950 20`} />
            ))}
          </svg>
          <div><h1>Request queue</h1><p className="subtitle">Triage requests and allocate work based on skills and capacity.</p></div>
          <button className="primary run-button" onClick={runAssignment} disabled={!queue || loading || busy !== null}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2 4 14h7l-1 8 10-13h-7z"/></svg>{busy === 'assign' ? 'Assigning…' : 'Run assignment'}
          </button>
        </section>

        <section className="metrics" aria-label="Queue metrics">
          <article className="metric">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 4h16v16H4z M8 9h8M8 14h5"/></svg>
            <div className="metric-label">Total requests</div><strong>{queue ? requests.length : '—'}</strong><small>Across all priorities</small>
          </article>
          <article className="metric">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12l3 3 5-6"/></svg>
            <div className="metric-label">Assigned</div><strong>{queue ? assignedCount : '—'}</strong><small>Allocated to an agent</small>
          </article>
          <article className="metric">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l4 2"/></svg>
            <div className="metric-label">Unassigned</div><strong>{queue ? requests.length - assignedCount : '—'}</strong><small>Awaiting allocation</small>
          </article>
          <article className="metric">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 18a10 10 0 1 1 18 0H3z M12 14l5-5M7 12h.1M11 8h.1"/></svg>
            <div className="metric-label">Capacity used</div><strong>{queue ? usedCapacity : '—'} <span>/ {queue ? totalCapacity : '—'} pts</span></strong><small><span>{queue ? totalCapacity - usedCapacity : '—'} {queue && totalCapacity - usedCapacity === 1 ? 'point' : 'points'} available</span></small>
          </article>
        </section>

        <div aria-live="polite">
          {feedback && <div className={`feedback ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
            <div><strong>{feedback.type === 'success' ? 'Success' : 'Something went wrong'}</strong><span>{feedback.text}</span></div>
            <button className="dismiss" onClick={() => setFeedback(null)} aria-label="Dismiss message">×</button>
          </div>}
        </div>

        <div className="workspace">
          <section className="panel queue-panel" aria-labelledby="requests-heading">
            <div className="panel-heading">
              <div><h2 id="requests-heading">Requests</h2><p>Sorted by priority and creation time.</p></div>
              <span className="count">{filtered.length} of {requests.length}</span>
            </div>
            <div className="filters">
              <label>Priority<select value={priority} onChange={e => setPriority(e.target.value)}>
                <option value="all">All priorities</option><option value="1">P1 · High</option><option value="2">P2 · Medium</option><option value="3">P3 · Low</option>
              </select></label>
              <label>Assignment<select value={assignment} onChange={e => setAssignment(e.target.value)}>
                <option value="all">All assignments</option><option value="assigned">Assigned</option><option value="unassigned">Unassigned</option>
              </select></label>
              <button className="text-button" onClick={() => { setPriority('all'); setAssignment('all'); }} disabled={priority === 'all' && assignment === 'all'}>Clear filters</button>
            </div>
            {loading && <div className="empty" role="status">Loading requests…</div>}
            {!loading && !queue && <div className="empty">Could not load the queue. <button className="secondary" onClick={() => void refresh()}>Try again</button></div>}
            {!loading && queue && filtered.length === 0 && <div className="empty">No requests match your filters.</div>}
            {!loading && queue && filtered.length > 0 &&
              <RequestTable filtered={filtered} agents={agents} />}
            <div className="table-footer"><span>{filtered.length} visible request{filtered.length !== 1 ? 's' : ''}</span><span>P1 is highest priority</span></div>
          </section>

          <aside className="sidebar">
            <section className="panel side-panel" aria-labelledby="agent-heading">
              <div className="side-heading"><h2 id="agent-heading">Agent capacity</h2><span className="count">{agents.length} agents</span></div>
              {agents.map(a =>
                <div className="agent" key={a.id}>
                  <div className="agent-top"><div className={`avatar avatar-${a.id}`}>{a.name.slice(0, 1)}</div><div className="agent-name"><strong>{a.name}</strong><span>{a.skills.map(s => skillLabel[s]).join(' · ')}</span></div><span className="agent-remaining"><strong>{a.remainingCapacity}</strong> left</span></div>
                  <div className="capacity-bar" role="meter" aria-label={`${a.name} used capacity`} aria-valuemin={0} aria-valuemax={a.capacityPoints} aria-valuenow={a.usedCapacity}><div className={a.remainingCapacity === 0 ? 'full' : ''} style={{ width: `${Math.max(0, Math.min(100, a.usedCapacity / a.capacityPoints * 100))}%` }}/></div>
                  <div className="bar-caption">{a.usedCapacity} of {a.capacityPoints} points used</div>
                </div>)}
              {agents.length === 0 && <p className="muted">No agent data yet.</p>}
            </section>
            <section className="panel side-panel" aria-labelledby="form-heading">
              <div className="side-heading"><h2 id="form-heading">Add request</h2></div>
              <form onSubmit={createRequest}>
                <label>Title<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Fix export issue" required minLength={3} maxLength={120}/></label>
                <div className="form-row">
                  <label>Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}><option value="1">P1 · High</option><option value="2">P2 · Medium</option><option value="3">P3 · Low</option></select></label>
                  <label>Skill<select value={form.skill} onChange={e => setForm({ ...form, skill: e.target.value })}><option value="api">API</option><option value="ui">UI</option><option value="data">Data</option><option value="security">Security</option></select></label>
                </div>
                <label>Effort points<input type="number" value={form.effortPoints} onChange={e => setForm({ ...form, effortPoints: e.target.value })} required min={1} max={5} step={1}/></label>
                <button type="submit" className="primary create-button" disabled={!queue || loading || busy !== null}>{busy === 'create' ? 'Creating…' : '+ Add request'}</button>
              </form>
            </section>
            {lastRun && <section className="panel side-panel" aria-labelledby="run-heading">
              <div className="side-heading"><h2 id="run-heading">Last assignment run</h2></div>
              <p className="result-count"><strong>{lastRun.assignedCount}</strong> newly assigned</p>
              {lastRun.unassigned.length > 0 ? <ul className="summary-list">{lastRun.unassigned.map(r => <li key={r.id}><span title={r.id}>{r.id}</span><span>{reasonLabel[r.reason]}</span></li>)}</ul> : <p className="muted">No requests remain unassigned.</p>}
            </section>}
          </aside>
        </div>
      </main>
    </>
  );
}
