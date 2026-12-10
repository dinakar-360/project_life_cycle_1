// Approvals queue for the signed-in Admin or Super Admin.
import { useState } from 'react';
import { ApprovalRow } from '../components/ApprovalRow';
import { PageHead, Seg } from '../components/ui';
import { useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { reviewStageFor } from '../lib/workflow';

export function Approvals() {
  const user = useUser();
  const { jobs } = useJobs();
  const [tab, setTab] = useState<'mine' | 'client'>('mine');
  const stage = reviewStageFor(user.role);
  const mine = jobs.filter((j) => j.stage === stage);
  const client = jobs.filter((j) => j.stage === 'with_client');
  const shown = tab === 'mine' ? mine : client;

  return (
    <>
      <PageHead
        eyebrow={user.role === 'super_admin' ? 'Super Admin · final approval' : 'Admin · first approval'}
        title="Approvals" accent="waiting"
        summary={`${mine.length} for you to review · ${client.length} with clients, waiting for their reply`}
      />
      <div className="bc-glass panel--list">
        <div className="panel__head">
          <div><div className="lbl">Queue</div><h2 className="h2" style={{ marginTop: 4 }}>{tab === 'mine' ? 'Your review' : 'With client'}</h2></div>
          <Seg label="Queue" value={tab} onChange={setTab} options={[{ value: 'mine', label: `Your review · ${mine.length}` }, { value: 'client', label: `With client · ${client.length}` }]} />
        </div>
        {shown.map((j) => <ApprovalRow key={j.id} job={j} />)}
        {shown.length === 0 && <div className="empty">Nothing waiting here.</div>}
      </div>
    </>
  );
}
