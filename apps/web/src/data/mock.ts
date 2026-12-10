// Phase 1 sample data, taken from the approved screens and the studio's Dec 9 job sheet.
// Phase 3 replaces this file with calls to the API on the NAS.
import type { Job, User } from './types';

export const USERS: User[] = [
  { id: 'sa', name: 'Studio head', role: 'super_admin', email: 'head@360bc.local' },
  { id: 'dinakar', name: 'Dinakar', role: 'admin', email: 'dinakar@360bc.local' },
  { id: 'hem', name: 'Hem', role: 'designer', email: 'hem@360bc.local' },
  { id: 'jayaprakash', name: 'Jayaprakash', role: 'designer', email: 'jayaprakash@360bc.local' },
  { id: 'vicky', name: 'Vicky', role: 'designer', email: 'vicky@360bc.local' },
  { id: 'david', name: 'David', role: 'designer', email: 'david@360bc.local' },
  { id: 'jayan', name: 'Jayan', role: 'designer', email: 'jayan@360bc.local' },
  { id: 'prem', name: 'Prem', role: 'designer', email: 'prem@360bc.local' },
  { id: 'nitheesh', name: 'Nitheesh', role: 'designer', email: 'nitheesh@360bc.local' },
  { id: 'dhivakar', name: 'Dhivakar', role: 'designer', email: 'dhivakar@360bc.local' },
  { id: 'lokesh', name: 'Lokesh', role: 'retoucher', email: 'lokesh@360bc.local' },
  { id: 'ram', name: 'Ram', role: 'editor', email: 'ram@360bc.local' },
];

export const ROLE_LABEL: Record<User['role'], string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  designer: 'Designer',
  editor: 'Video editor',
  retoucher: 'Retoucher',
};

export const JOB_TYPES: { type: string; kind: string }[] = [
  { type: 'Hoarding', kind: 'HRD' },
  { type: 'Adapt', kind: 'ADP' },
  { type: 'Brochure', kind: 'BRO' },
  { type: 'KV', kind: 'KV' },
  { type: 'Carousel', kind: 'CAR' },
  { type: 'Web banner', kind: 'WEB' },
  { type: 'Newspaper AD', kind: 'AD' },
  { type: 'Lamp post', kind: 'LMP' },
  { type: 'Flyer', kind: 'FLY' },
  { type: 'Logo', kind: 'LOGO' },
  { type: 'Retouch', kind: 'RET' },
  { type: 'Social post', kind: 'SM' },
  { type: 'Packaging', kind: 'PKG' },
  { type: 'Video', kind: 'VID' },
];

const v1 = (date = '9 Dec', note = 'First version') => [{ n: 1, date, note }];

type Seed = Partial<Job> & Pick<Job, 'id' | 'client' | 'title' | 'type' | 'kind' | 'assigneeId' | 'stage' | 'sub'>;
const job = (s: Seed): Job => ({
  priority: 'normal',
  due: 'Tomorrow, 6:00 PM',
  dueToday: false,
  round: 1,
  versions: [],
  log: [{ t: '9 Dec', text: 'Dinakar assigned the job', tone: 'neutral' }],
  assignedAt: '9 Dec, 6:10 PM',
  timeSpent: '0 min',
  ...s,
});

export const JOBS: Job[] = [
  job({
    id: 'j-avadi', client: 'Challani', title: 'Avadi expo AD', type: 'Newspaper AD', kind: 'AD', assigneeId: 'jayaprakash',
    stage: 'admin_review', priority: 'rush', due: 'Today, 2:00 PM', dueToday: true, round: 2, sub: 'due 2 PM',
    timeSpent: '3 h 45 min', specs: ['25 × 33 cm', 'CMYK · 300 dpi', 'PDF + JPG · 18.4 MB', 'Illustrator'],
    versions: [{ n: 1, date: '9 Dec', note: 'First layout' }, { n: 2, date: 'today', note: 'Larger expo dates, logo lock-up fixed' }],
    log: [
      { t: '11:52 AM', text: 'Jayaprakash uploaded v2: larger expo dates, logo lock-up fixed', tone: 'progress' },
      { t: '10:30 AM', text: 'Dinakar requested changes on v1: dates hard to read at print size', tone: 'changes' },
      { t: '9:40 AM', text: 'Jayaprakash sent v1 for Admin review', tone: 'review' },
      { t: '9 Dec', text: 'Dinakar assigned the job, marked Rush, due 10 Dec 2 PM', tone: 'neutral' },
    ],
  }),
  job({ id: 'j-aura', client: 'RLD', title: 'Aura hoardings, new set (5)', type: 'Hoarding', kind: 'HRD', assigneeId: 'hem', stage: 'admin_review', sub: '5 of 5 done · sent 2 h ago', versions: v1('today'), timeSpent: '6 h 10 min', specs: ['40 × 20 ft', 'CMYK · 72 dpi', '5 files · 212 MB', 'Photoshop'] }),
  job({ id: 'j-vriksha', client: 'G Square', title: 'Vriksha brochure', type: 'Brochure', kind: 'BRO', assigneeId: 'jayan', stage: 'superadmin_review', sub: 'Admin approved by Dinakar, 11:20 AM', versions: v1('today'), timeSpent: '7 h 30 min', specs: ['A4 · 12 pages', 'CMYK · 300 dpi', 'PDF · 46 MB', 'InDesign'] }),
  job({ id: 'j-solitaire', client: 'Solitaire', title: 'Hoarding adapts, round 2', type: 'Adapt', kind: 'ADP', assigneeId: 'prem', stage: 'admin_review', round: 2, sub: 'client changes applied', versions: [{ n: 1, date: '8 Dec', note: 'Adapts in 4 sizes' }, { n: 2, date: 'today', note: 'Client changes applied' }] }),
  job({ id: 'j-sikkie', client: 'Sikkie', title: 'Web banners', type: 'Web banner', kind: 'WEB', assigneeId: 'hem', stage: 'admin_review', due: 'Today, 5:00 PM', dueToday: true, sub: '6 sizes · sent 40 min ago', versions: v1('today') }),
  job({ id: 'j-sevenhills', client: 'Gsquare', title: 'Seven hills AD', type: 'Newspaper AD', kind: 'AD', assigneeId: 'vicky', stage: 'superadmin_review', sub: 'Admin approved by Dinakar, 10:05 AM', versions: v1('today') }),
  job({ id: 'j-flyer', client: 'RLD', title: 'Digital zone flyer', type: 'Flyer', kind: 'FLY', assigneeId: 'hem', stage: 'changes', due: 'Today, 3:00 PM', dueToday: true, round: 2, sub: 'Correction round 1 · due 3 PM', versions: v1('9 Dec'),
    changes: { from: 'admin', by: 'Dinakar', note: 'Make the QR bigger, at least 30 mm. Fix the address line on the back.', at: '10:48 AM' } }),
  job({ id: 'j-shareathon', client: 'GT', title: 'Shareathon post', type: 'Social post', kind: 'SM', assigneeId: 'hem', stage: 'assigned', sub: 'Normal priority · due tomorrow' }),
  job({ id: 'j-smartflow', client: 'Smartflow', title: 'Package design', type: 'Packaging', kind: 'PKG', assigneeId: 'jayaprakash', stage: 'assigned', sub: 'can wait', due: 'Next week' }),
  job({ id: 'j-logo', client: 'Gsquare', title: '1 new project logo', type: 'Logo', kind: 'LOGO', assigneeId: 'vicky', stage: 'assigned', sub: 'Normal' }),
  job({ id: 'j-mishri', client: 'Mishri', title: 'Checker board for selfie', type: 'KV', kind: 'KV', assigneeId: 'lokesh', stage: 'assigned', sub: 'Normal' }),
  job({ id: 'j-arch', client: 'Challani', title: 'Arch', type: 'Hoarding', kind: 'HRD', assigneeId: 'jayaprakash', stage: 'assigned', sub: 'Normal' }),
  job({ id: 'j-median', client: 'Challani', title: 'Centre median', type: 'Lamp post', kind: 'LMP', assigneeId: 'jayaprakash', stage: 'assigned', sub: 'Normal' }),
  job({ id: 'j-qr', client: '360 QR', title: 'One creative, generic', type: 'Social post', kind: 'SM', assigneeId: 'david', stage: 'assigned', sub: 'Normal' }),
  job({ id: 'j-rajparis', client: 'Rajparis', title: 'Launch reel', type: 'Video', kind: 'VID', assigneeId: 'ram', stage: 'assigned', sub: 'Normal' }),
  job({ id: 'j-kv', client: 'GT', title: 'Sharathon KV, 2 options', type: 'KV', kind: 'KV', assigneeId: 'david', stage: 'in_progress', progress: 60, sub: 'since 10:15' }),
  job({ id: 'j-calendar', client: 'Challani', title: 'Calendar', type: 'Brochure', kind: 'BRO', assigneeId: 'jayaprakash', stage: 'in_progress', progress: 30, sub: 'since 11:00' }),
  job({ id: 'j-retouch', client: 'Sikke and MMM', title: 'Product photo retouch', type: 'Retouch', kind: 'RET', assigneeId: 'lokesh', stage: 'in_progress', progress: 38, sub: '3 of 8' }),
  job({ id: 'j-rldset', client: 'RLD', title: 'New set of hoardings', type: 'Hoarding', kind: 'HRD', assigneeId: 'david', stage: 'in_progress', progress: 20, sub: 'since 10:40' }),
  job({ id: 'j-smposters', client: 'Challani', title: 'SM posters', type: 'Social post', kind: 'SM', assigneeId: 'jayan', stage: 'in_progress', progress: 50, sub: 'since 10:05' }),
  job({ id: 'j-pressana', client: 'Pressana infra', title: 'Walkthrough video', type: 'Video', kind: 'VID', assigneeId: 'ram', stage: 'in_progress', progress: 45, sub: 'rough cut' }),
  job({ id: 'j-profile', client: '360BC', title: 'Company profile', type: 'Brochure', kind: 'BRO', assigneeId: 'lokesh', stage: 'in_progress', progress: 70, sub: 'since 9 Dec' }),
  job({ id: 'j-mumbai', client: 'Gsquare', title: 'Mumbai creative adapts', type: 'Adapt', kind: 'ADP', assigneeId: 'prem', stage: 'with_client', sub: 'sent yesterday', versions: v1() }),
  job({ id: 'j-branding', client: 'Sidharth', title: 'Solitaire office branding', type: 'KV', kind: 'KV', assigneeId: 'vicky', stage: 'with_client', sub: 'sent 9 Dec', versions: v1() }),
  job({ id: 'j-carousel', client: 'GT', title: 'Carousel', type: 'Carousel', kind: 'CAR', assigneeId: 'vicky', stage: 'with_client', sub: 'sent 9 Dec', versions: v1() }),
  job({ id: 'j-skydrem', client: 'Skydrem', title: 'Promo video', type: 'Video', kind: 'VID', assigneeId: 'ram', stage: 'with_client', sub: 'sent 8 Dec', versions: v1('8 Dec') }),
  job({ id: 'j-solchanges', client: 'Solitaire', title: 'Hoarding adapts', type: 'Adapt', kind: 'ADP', assigneeId: 'nitheesh', stage: 'changes', priority: 'rush', due: 'Today, 6:00 PM', dueToday: true, round: 2, sub: 'client · round 2', versions: v1('8 Dec'),
    changes: { from: 'client', by: 'Solitaire (recorded by Dinakar)', note: 'Use the new phone number and move the logo to the top right.', at: '9:30 AM' } }),
  job({ id: 'j-diwali', client: 'Challani', title: 'Festive post', type: 'Social post', kind: 'SM', assigneeId: 'dhivakar', stage: 'approved', sub: 'client approved 9 Dec', versions: v1() }),
  job({ id: 'j-reprint', client: 'RLD', title: 'Brochure reprint', type: 'Brochure', kind: 'BRO', assigneeId: 'nitheesh', stage: 'cancelled', sub: 'cancelled by client' }),
];

/** Studio statistics that Phase 5 calculates from real data. */
export const STATS = {
  deliveredWeek: 128,
  deliveredDelta: '+12%',
  weeklyTarget: 178,
  firstTimeApproval: 86,
  avgTurnaround: '6.4 h',
  turnaroundDelta: '−0.8 h',
  activeClients: 18,
  capacity: 82,
  perDay: [['Mon', 18], ['Tue', 24], ['Wed', 21], ['Thu', 27], ['Fri', 23], ['Sat', 15]] as [string, number][],
  topClients: [['G Square', 14], ['Challani', 11], ['RLD', 9], ['GT', 7], ['Solitaire', 6]] as [string, number][],
  team: [
    { id: 'hem', delivered: 24, avg: '2.6 h', firstTime: 88, rating: 4.8, week: [3, 5, 4, 6, 4, 2] },
    { id: 'jayaprakash', delivered: 21, avg: '3.1 h', firstTime: 81, rating: 4.6, week: [4, 3, 4, 5, 3, 2] },
    { id: 'vicky', delivered: 19, avg: '2.9 h', firstTime: 84, rating: 4.6, week: [3, 4, 3, 4, 3, 2] },
    { id: 'lokesh', delivered: 18, avg: '1.8 h', firstTime: 92, rating: 4.7, week: [3, 3, 4, 3, 3, 2] },
    { id: 'david', delivered: 14, avg: '3.8 h', firstTime: 71, rating: 4.1, week: [2, 3, 2, 3, 2, 2] },
    { id: 'ram', delivered: 9, avg: '5.2 h', firstTime: 78, rating: 4.3, week: [1, 2, 2, 2, 1, 1] },
  ],
};

/** The demo's fixed "today". */
export const TODAY_LABEL = 'Thursday, 10 Dec';
