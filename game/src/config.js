// Street Cup — 5-a-side street soccer. Fixed numbers every other module shares.
// The pitch is drawn on a 1280x480 canvas; the game world uses the same units.

export const VIEW = { width: 1280, height: 480 };

export const PITCH = {
  left: 90, top: 64, right: 1190, bottom: 416,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get cx() { return (this.left + this.right) / 2; },
  get cy() { return (this.top + this.bottom) / 2; },
};

export const GOAL = { width: 14, mouth: 96, depth: 22 };

export const MATCH = {
  seconds: 120,          // a full match lasts 2 real minutes, shown as 90'
  playersPerSide: 5,     // 1 keeper + 4 outfield
  chargeMax: 1.6,        // seconds to a fully charged power shot
  sweetLow: 0.62,        // charge window that banks the payoff
  sweetHigh: 0.92,
};

// Eight fictional Lagos street teams. Colours and short names are original.
export const TEAMS = [
  { id: 'eko',     name: 'Eko Ballers',    short: 'EKO', colour: '#f5b301', dark: '#8a6400', home: 'Tafawa Balewa Square' },
  { id: 'yaba',    name: 'Yaba Flickers',  short: 'YAB', colour: '#2ec4b6', dark: '#14655e', home: 'Yaba College Ground' },
  { id: 'surulere',name: 'Surulere Strikers', short: 'SUR', colour: '#e63946', dark: '#7d1420', home: 'Surulere Cage' },
  { id: 'lekki',   name: 'Lekki Wave',     short: 'LEK', colour: '#4361ee', dark: '#1d2f7a', home: 'Lekki Beach Pitch' },
  { id: 'ikeja',   name: 'Ikeja Rockets',  short: 'IKE', colour: '#ff7b00', dark: '#8a4200', home: 'Ikeja GRA Cage' },
  { id: 'ajegunle',name: 'Ajegunle Lions', short: 'AJE', colour: '#7b2cbf', dark: '#3d1560', home: 'Ajegunle Concrete' },
  { id: 'ikorodu', name: 'Ikorodu Thunder',short: 'IKO', colour: '#06d6a0', dark: '#035c45', home: 'Ikorodu Field' },
  { id: 'badagry', name: 'Badagry Sharks', short: 'BAD', colour: '#ef476f', dark: '#7a1c33', home: 'Badagry Sand' },
];

export const STADIUMS = [
  { id: 'square', name: 'Tafawa Balewa Square', grass: '#2f9e44', line: '#e9f5e9', crowd: '#f5b301' },
  { id: 'cage',   name: 'Surulere Cage',        grass: '#2b8a3e', line: '#f1f3f5', crowd: '#e63946' },
  { id: 'beach',  name: 'Lekki Beach Pitch',    grass: '#69b7a5', line: '#fff8e1', crowd: '#4361ee' },
];

// First names for the players on a team sheet (fictional, reused across teams).
export const FIRST_NAMES = ['Tunde', 'Chidi', 'Ada', 'Kunle', 'Ngozi', 'Femi', 'Amina', 'Segun', 'Blessing', 'Yemi', 'Ife', 'Damilola'];
export const LAST_NAMES = ['Okafor', 'Adeyemi', 'Balogun', 'Eze', 'Ogunleye', 'Ibrahim', 'Adebayo', 'Nwosu', 'Olawale', 'Mensah', 'Afolabi', 'Uche'];

export const COMMENTARY = {
  kickoff: 'Kick-off! Street Cup under the Lagos lights.',
  goal: 'GOAL! Top bins — the keeper had no chance!',
  save: 'What a save! The keeper reads it and claws it away.',
  post: 'OFF THE POST! Inches away from a screamer.',
  charge: 'He winds up... the power shot is loading...',
  sweet: 'SWEET SPOT! Full power, perfect placement!',
  tackle: 'Crunching tackle — ball breaks loose!',
  fulltime: "Full-time! The street has its winner.",
  penaltyGoal: 'Buried! Bottom corner, keeper goes the wrong way.',
  penaltySave: 'Saved! The keeper guesses right!',
};
