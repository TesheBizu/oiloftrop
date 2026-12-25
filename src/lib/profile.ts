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
  about: {
    paragraphs: [
      'I work on every part of an app, from the database to the screen. ' +
        'I’m strongest at the front end: responsive interfaces made of reusable React components.',
      'My two main projects are a mobile app that manages queues for places like clinics and banks, ' +
        'and a book shop system that I planned, built and tested with a team in C#.',
      'I use Git for version control and Docker for consistent development environments, ' +
        'and I have a foundation in natural language processing.',
    ],
    timeline: [
      { when: '2024', what: 'Started my degree', detail: 'BSc in Information Systems, Bahir Dar University' },
      { when: 'April 2026', what: 'Shared the Book Shopping System', detail: 'Team project in C# and .NET' },
      { when: 'May 2026', what: 'Built the first Smart Queue app', detail: 'Flutter, Firebase and Riverpod' },
      { when: 'June 2027', what: 'Graduating', detail: 'Expected finish of my degree' },
    ],
  },
};
