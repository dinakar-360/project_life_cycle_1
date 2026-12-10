// Studio statistics still shown as sample figures. Phase 5 calculates these from the reviews and
// time entries in the database; until then the dashboards label them as samples.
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
    { name: 'Hem', title: 'Designer', delivered: 24, avg: '2.6 h', firstTime: 88, rating: 4.8, week: [3, 5, 4, 6, 4, 2] },
    { name: 'Jayaprakash', title: 'Designer', delivered: 21, avg: '3.1 h', firstTime: 81, rating: 4.6, week: [4, 3, 4, 5, 3, 2] },
    { name: 'Vicky', title: 'Designer', delivered: 19, avg: '2.9 h', firstTime: 84, rating: 4.6, week: [3, 4, 3, 4, 3, 2] },
    { name: 'Lokesh', title: 'Retoucher', delivered: 18, avg: '1.8 h', firstTime: 92, rating: 4.7, week: [3, 3, 4, 3, 3, 2] },
    { name: 'David', title: 'Designer', delivered: 14, avg: '3.8 h', firstTime: 71, rating: 4.1, week: [2, 3, 2, 3, 2, 2] },
    { name: 'Ram', title: 'Video editor', delivered: 9, avg: '5.2 h', firstTime: 78, rating: 4.3, week: [1, 2, 2, 2, 1, 1] },
  ],
};

/** Demo accounts from the development seed (apps/server/src/seed-data.ts). Development builds only. */
export const DEMO_ACCOUNTS = import.meta.env.DEV
  ? { password: 'Cycle360-demo-2026', people: [['Super Admin', 'head@360bc.local'], ['Dinakar · Admin', 'dinakar@360bc.local'], ['Hem · Designer', 'hem@360bc.local'], ['Ram · Video editor', 'ram@360bc.local']] as [string, string][] }
  : null;
