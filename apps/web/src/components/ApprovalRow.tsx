// One row in an approvals queue: tile, Client · Job, who/when, stage badge, two actions.
import { Link } from 'react-router-dom';
import type { Job } from '../data/types';
import { useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { decisionFor } from '../lib/workflow';
import { JobBadge, Tile, useToast, userName } from './ui';

export function ApprovalRow({ job, large }: { job: Job; large?: boolean }) {
  const user = useUser();
  const { dispatch } = useJobs();
  const toast = useToast();
  const d = decisionFor(job, user.role);
  const toClient = job.stage === 'superadmin_review';

  return (
    <div className="row" style={large ? { padding: '16px 24px' } : undefined}>
      <Tile kind={job.kind} large={large} />
      <div className="row__body">
        <div className="row__title" style={large ? { fontSize: 17 } : undefined}>
          <Link to={`/approvals/${job.id}`}>{job.client} <span className="muted" style={{ fontWeight: 400 }}>·</span> {job.title}</Link>
        </div>
        <div className="row__sub">{userName(job.assigneeId)} · {job.sub}</div>
      </div>
      {!large && <JobBadge job={job} />}
      {d.kind === 'review' && (
        <div className="row__actions">
          <Link className="bc-btn bc-btn--secondary bc-btn--sm" to={`/approvals/${job.id}`}>{toClient ? 'Send back' : 'Changes'}</Link>
          <button type="button" className="bc-btn bc-btn--primary bc-btn--sm" onClick={() => {
            dispatch({ type: 'approve', id: job.id, by: user });
            toast(toClient ? `${job.client} · ${job.title} is ready to send to the client` : `Approved ${job.client} · ${job.title}; sent to Super Admin`);
          }}>{toClient ? 'Approve · send to client' : 'Approve'}</button>
        </div>
      )}
      {d.kind === 'client' && (
        <div className="row__actions"><Link className="bc-btn bc-btn--secondary bc-btn--sm" to={`/approvals/${job.id}`}>Record client reply</Link></div>
      )}
    </div>
  );
}
