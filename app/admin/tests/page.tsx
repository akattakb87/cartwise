import { q } from '@/lib/db';
import { addTest, deleteTest, updateTest } from '../actions';

export default async function Tests() {
  const rows = await q(`SELECT * FROM test_log ORDER BY created_at`);
  const people = new Set(rows.map((r) => r.participant)).size;
  const unaided = rows.filter((r) => r.completed_unaided === true).length;
  const judged = rows.filter((r) => r.completed_unaided !== null).length;
  return (
    <>
      <div className="spread">
        <div>
          <h1>User-test log</h1>
          <p className="muted small">Record each observed session: task → hesitation or failure → change → retest result. This is the evidence for your submission.</p>
        </div>
        <a className="btn secondary" href="/admin/tests/export">Download as Markdown</a>
      </div>
      <div className="kpis">
        <div className="kpi"><b>{people}</b><span className="muted small">Participants</span></div>
        <div className="kpi"><b>{rows.length}</b><span className="muted small">Observations</span></div>
        <div className="kpi"><b>{judged ? `${unaided}/${judged}` : '—'}</b><span className="muted small">Completed unaided</span></div>
      </div>

      <form action={addTest} className="card stack">
        <h3>Add an observation</h3>
        <div className="grid">
          <div><label>Participant</label><input type="text" name="participant" required placeholder="P1 (no full names)" /></div>
          <div><label>Task</label><input type="text" name="task" required placeholder="Create a watch for a product you plan to buy" /></div>
          <div><label>Completed without help?</label>
            <select name="completed_unaided" defaultValue=""><option value="">Not judged</option><option value="yes">Yes</option><option value="no">No</option></select></div>
        </div>
        <div><label>Hesitation or failure observed</label><textarea name="hesitation" /></div>
        <div className="grid">
          <div><label>Change made</label><textarea name="change_made" /></div>
          <div><label>Retest result</label><textarea name="retest_result" /></div>
        </div>
        <div><button type="submit">Add to log</button></div>
      </form>

      {rows.map((r) => (
        <div key={r.id} className="card stack">
          <div className="spread">
            <div><b>{r.participant}</b> · {r.task}{' '}
              {r.completed_unaided === true && <span className="badge green">Unaided</span>}
              {r.completed_unaided === false && <span className="badge amber">Needed help</span>}</div>
            <form action={deleteTest}><input type="hidden" name="id" value={r.id} /><button className="link" type="submit">Delete</button></form>
          </div>
          {r.hesitation && <div><span className="muted small">Hesitation: </span>{r.hesitation}</div>}
          <form action={updateTest} className="grid">
            <input type="hidden" name="id" value={r.id} />
            <div><label className="small">Change made</label><textarea name="change_made" defaultValue={r.change_made} /></div>
            <div><label className="small">Retest result</label><textarea name="retest_result" defaultValue={r.retest_result} /></div>
            <div><button className="secondary" type="submit">Save</button></div>
          </form>
        </div>
      ))}
    </>
  );
}
