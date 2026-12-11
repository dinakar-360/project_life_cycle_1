/** Demo accounts from the development seed (apps/server/src/seed-data.ts). Development builds only. */
export const DEMO_ACCOUNTS = import.meta.env.DEV
  ? { password: 'Cycle360-demo-2026', people: [['Super Admin', 'head@360bc.local'], ['Dinakar · Admin', 'dinakar@360bc.local'], ['Hem · Designer', 'hem@360bc.local'], ['Ram · Video editor', 'ram@360bc.local']] as [string, string][] }
  : null;
