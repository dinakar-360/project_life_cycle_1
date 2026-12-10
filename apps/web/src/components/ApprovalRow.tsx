// One row in an approvals queue: tile, Client · Job, who/when, stage badge, two actions.
import { Link } from 'react-router-dom';
import type { Job } from '../data/types';
import { useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { decisionFor } from '@cycle360/shared';
import { JobBadge, Tile, useToast } from './ui';

export function ApprovalRow({ job, large }: { job: Job; large?: boolean }) {
  const user = useUser();
  const { dispatch } = useJobs();
  const toast = useToast();
  const d = decisionFor(job, { id: user.id, role: user.role });

  return (
    <div className="row" style={large ? { padding: '16px 24px' } : undefined}>
      <Tile kind={job.kind} large={large} />
      <div className="row__body">
        <div className="row__title" style={large ? { fontSize: 17 } : undefined}>
          <Link to={`/approvals/${job.id}`}>{job.client} <span className="muted" style={{ fontWeight: 400 }}>·</span> {job.title}</Link>
        </div>
        <div className="row__sub">{job.assigneeName} · {job.sub}</div>
      </div>
      {!large && <JobBadge job={job} />}
      {d.kind === 'review' && (
        <div className="row__actions">
          <Link className="bc-btn bc-btn--secondary bc-btn--sm" to={`/approvals/${job.id}`}>{d.kind === 'review' && d.approveLabel.includes('client') ? 'Send back' : 'Changes'}</Link>
          <button type="button" className="bc-btn bc-btn--primary bc-btn--sm" onClick={async () => {
            if (await dispatch({ type: 'approve', id: job.id })) toast(d.approveLabel.includes('client') ? `${job.client} · ${job.title} is ready to send to the client` : `Approved ${job.client} · ${job.title}; sent to Super Admin`);
          }}>{d.approveLabel.includes('client') ? 'Approve · send to client' : 'Approve'}</button>
        </div>
      )}
      {d.kind === 'client' && (
        <div className="row__actions"><Link className="bc-btn bc-btn--secondary bc-btn--sm" to={`/approvals/${job.id}`}>Record client reply</Link></div>
      )}
    </div>
  );
}
