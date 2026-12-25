/**
 * lib/profile.ts
 *
 * The facts about Teshome that the page shows. Edit them here.
 */
export const profile = {
  name: 'Teshome Bizuayehu',
  role: 'Fullstack Developer',
  bio:
    'I build responsive web and mobile apps, and front-end work is my strongest side. ' +
    'I’m a fourth-year Information Systems student at Bahir Dar University.',
  email: 'teshelin7@gmail.com',
  github: 'https://github.com/TesheBizu',
  linkedin: 'https://linkedin.com/in/teshome-bizuayehu',
  /** File in the public folder; replace it there to update the CV */
  cv: `${import.meta.env.BASE_URL}Teshome-Bizuayehu-CV.pdf`,
  facts: [
    { label: 'Location', value: 'Bahir Dar, Ethiopia' },
    { label: 'Main tools', value: 'React, .NET, Flutter' },
    { label: 'Graduating', value: 'June 2027' },
    { label: 'Languages', value: 'English, Amharic' },
  ],
};
