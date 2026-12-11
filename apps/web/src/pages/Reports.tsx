// Monthly client reports. Designers/editors: one card per client they delivered for. Admin / Super Admin: every report, by what needs doing.
import { monthKeyOf, previousMonthKey, type ReportCardDTO, type ReportDTO } from '@cycle360/shared';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Avatar, Badge, PageHead, useToast } from '../components/ui';
import { api, ApiFailure } from '../lib/api';
import { ClientLogo } from '../lib/brand';
import { monthLabel, shiftMonth, STAGE_LABEL } from '../lib/reports';
import { useSession } from '../lib/session';

export function Reports() {
  const { user } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const month = params.get('month') ?? previousMonthKey();
  const thisMonth = monthKeyOf(new Date());
  const [cards, setCards] = useState<ReportCardDTO[] | null>(null);
  const [busy, setBusy] = useState('');
  const member = user?.role === 'member';

  useEffect(() => {
    setCards(null);
    api.get<{ reports: ReportCardDTO[] }>(`/reports?month=${month}`).then((r) => setCards(r.reports)).catch(() => setCards([]));
  }, [month]);

  async function start(c: ReportCardDTO) {
    setBusy(c.client.id);
    try {
      const r = await api.post<{ report: ReportDTO }>('/reports', { clientId: c.client.id, month });
      navigate(`/reports/${r.report.id}`);
    } catch (err) { toast(err instanceof ApiFailure ? err.message : 'That didn’t work.', 'error'); setBusy(''); }
  }

  const monthNav = (
    <div className="p6-month" role="group" aria-label="Month">
      <button type="button" className="bc-btn bc-btn--secondary bc-btn--sm" onClick={() => setParams({ month: shiftMonth(month, -1) })} aria-label="Previous month">‹</button>
      <b>{monthLabel(month)}</b>
      <button type="button" className="bc-btn bc-btn--secondary bc-btn--sm" onClick={() => setParams({ month: shiftMonth(month, 1) })} disabled={month >= thisMonth} aria-label="Next month">›</button>
    </div>
  );

  const row = (c: ReportCardDTO) => {
    const r = c.report;
    const [label, tone] = r ? STAGE_LABEL[r.stage] : ['Not started', 'neutral' as const];
    const open = () => r && navigate(`/reports/${r.id}`);
    return (
      <div key={c.client.id + c.author.id} className="row">
        <ClientLogo c={c.client} />
        <div className="row__body">
          <div className="row__title">{c.client.name}{member ? ` · ${c.monthLabel}` : <> · <span className="muted">{c.author.name}</span></>}</div>
          <div className="row__sub">{c.creatives ? `${c.creatives} client-approved creative${c.creatives === 1 ? '' : 's'}` : 'No delivered creatives this month'}{r && r.round > 1 ? ` · round ${r.round}` : ''}</div>
        </div>
        <Badge tone={tone}>{label}</Badge>
        {!r && member && c.creatives > 0 && <button type="button" className="bc-btn bc-btn--primary bc-btn--sm" disabled={busy === c.client.id} onClick={() => start(c)}>Start report</button>}
        {r && member && r.stage === 'draft' && <button type="button" className="bc-btn bc-btn--primary bc-btn--sm" onClick={open}>Continue</button>}
        {r && !(member && r.stage === 'draft') && <button type="button" className="bc-btn bc-btn--secondary bc-btn--sm" onClick={open}>Open</button>}
      </div>
    );
  };

  if (member) {
    return (
      <>
        <PageHead eyebrow="My reports" title="Monthly" accent="reports" summary="One report per client: your client-approved creatives, as PDF and PPT in the client’s colours. Admin and Super Admin approve it before it goes out." actions={monthNav} />
        <div className="bc-glass panel--list" style={{ gap: 0 }}>
          {cards === null && <div className="empty">Loading…</div>}
          {cards?.length === 0 && <div className="empty">No client-approved creatives in {monthLabel(month)}, so there’s nothing to report.</div>}
          {cards?.map(row)}
        </div>
      </>
    );
  }

  const waiting = (cards ?? []).filter((c) => c.report && (c.report.stage === 'admin_review' || (user?.role === 'super_admin' && c.report.stage === 'superadmin_review')));
  const ready = (cards ?? []).filter((c) => c.report?.stage === 'approved');
  const rest = (cards ?? []).filter((c) => !waiting.includes(c) && !ready.includes(c));
  return (
    <>
      <PageHead eyebrow="Insights" title="Client" accent="reports" summary="Each designer and editor builds one report per client per month. Approve it here, download the PDF or PPT, send it, then mark it as sent." actions={monthNav} />
      {cards === null && <div className="bc-glass panel--list"><div className="empty">Loading…</div></div>}
      {cards && (
        <section className="split">
          <div className="split__main" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="bc-glass panel--list" style={{ gap: 0 }}>
              <div className="panel__head"><div><div className="lbl">Waiting for you</div></div><span className="caption">{waiting.length}</span></div>
              {waiting.length ? waiting.map(row) : <div className="empty">Nothing to approve.</div>}
            </div>
            <div className="bc-glass panel--list" style={{ gap: 0 }}>
              <div className="panel__head"><div><div className="lbl">Everyone · {monthLabel(month)}</div></div><span className="caption">{rest.length}</span></div>
              {rest.length ? rest.map(row) : <div className="empty">No other reports this month.</div>}
            </div>
          </div>
          <div className="split__side">
            <div className="panel bc-glass" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="lbl">Approved · ready to send</div>
              {ready.length === 0 && <p className="caption">Reports approved by the Super Admin show up here.</p>}
              {ready.map((c) => (
                <button type="button" key={c.report!.id} className="p6-send p6-send--link" onClick={() => navigate(`/reports/${c.report!.id}`)}>
                  <Avatar name={c.author.name} size="sm" />
                  <div><b>{c.client.name}</b><span className="small muted">{c.author.name} · {c.creatives} creatives</span></div>
                  <Icon name="download" size={16} />
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
