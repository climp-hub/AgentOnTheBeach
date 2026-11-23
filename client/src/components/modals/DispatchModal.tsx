import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useUIStore } from '../../store/uiStore';
import { callLegacy } from '../../legacy/legacyGlobals';
import { useLegacyModalOpen } from '../../legacy/useLegacyModalOpen';

const DEFAULTS = {
  title: 'Architect Real-Time Agent Memory Stream',
  description: 'Design and implement sub-millisecond memory cache layer with automated lead review and test validation.',
  priority: 'high'
};

const FALLBACK_DEPARTMENTS = ['Engineering', 'Research & Strategy', 'Quality & Testing'];

const PRIORITIES = [
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'medium', label: 'Medium' }
];

/** "Dispatch Initiative" form. Content of the legacy #dispatch-modal frame (opened by openDispatchModal()). */
export function DispatchModal() {
  const open = useLegacyModalOpen('dispatch-modal');
  const storeDepartments = useUIStore(s => s.departments);
  const departments = storeDepartments.length ? storeDepartments : FALLBACK_DEPARTMENTS;

  const [title, setTitle] = useState(DEFAULTS.title);
  const [description, setDescription] = useState(DEFAULTS.description);
  const [department, setDepartment] = useState(departments[0]);
  const [priority, setPriority] = useState(DEFAULTS.priority);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // Keep the selected department valid when the server's department list arrives or changes.
  useEffect(() => {
    if (!departments.includes(department)) setDepartment(departments[0]);
  }, [departments, department]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    titleRef.current?.focus();
    titleRef.current?.select();
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Give the initiative a title.');
      titleRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await (callLegacy('dispatchInitiative', {
        title: trimmed,
        description: description.trim(),
        department,
        priority
      }) as Promise<{ success: boolean; error?: string }> | undefined);
      if (result && !result.success) setError(result.error || 'The server rejected the initiative.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="modal-box" onSubmit={submit} aria-labelledby="dispatch-modal-title" noValidate>
      <h2 id="dispatch-modal-title">🚀 Dispatch Initiative to Beach Office</h2>
      <div className="form-group">
        <label htmlFor="task-title">Initiative Title</label>
        <input
          ref={titleRef}
          type="text"
          id="task-title"
          value={title}
          onChange={e => setTitle(e.target.value)}
          aria-invalid={error !== null && !title.trim()}
          required
        />
      </div>
      <div className="form-group">
        <label htmlFor="task-desc">Scope & Requirements</label>
        <textarea id="task-desc" value={description} onChange={e => setDescription(e.target.value)} />
      </div>
      <div className="form-group">
        <label htmlFor="task-dept">Target Department</label>
        <select id="task-dept" value={department} onChange={e => setDepartment(e.target.value)}>
          {departments.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="task-priority">Priority</label>
        <select id="task-priority" value={priority} onChange={e => setPriority(e.target.value)}>
          {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions">
        <button type="button" className="btn btn-glass" onClick={() => callLegacy('closeModal')}>Cancel</button>
        <button type="submit" className="btn btn-green" disabled={submitting}>
          {submitting ? 'Launching…' : 'Launch Pipeline'}
        </button>
      </div>
    </form>
  );
}
