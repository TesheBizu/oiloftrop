/**
 * lib/profile.ts
 *
 * The facts about Teshome that the page shows. Edit them here.
 */
interface Milestone {
  what: string;
  when?: string;
  role?: string;
  company?: { name: string; link: string };
  text?: string;
}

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
  /** `colour` is the tyre compound that marks the category in both views */
  skills: [
    {
      area: 'Front end', colour: '#FF3B30',
      tools: ['React', 'Tailwind CSS', 'JavaScript', 'HTML', 'CSS'],
      proof: 'This website is built with React and Tailwind CSS.',
    },
    {
      area: 'Back end', colour: '#FFC21A',
      tools: ['C#', '.NET', 'Node.js', 'Express', 'PHP', 'Java'],
      proof: 'The Book Shopping System runs on C# and .NET.',
    },
    {
      area: 'Databases', colour: '#F4F1E8',
      tools: ['MySQL', 'SQL Server', 'PostgreSQL', 'MongoDB', 'Firebase'],
      proof: 'Smart Queue uses Firebase, and the book shop uses SQL Server.',
    },
    {
      area: 'Mobile', colour: '#2FBF5B',
      tools: ['Flutter', 'Dart', 'Riverpod'],
      proof: 'Smart Queue is a Flutter app.',
    },
    {
      area: 'Workflow', colour: '#2F8CFF',
      tools: ['Git', 'GitHub', 'Docker'],
      proof: 'All my projects are on GitHub.',
    },
  ],
  /**
   * `image` is a picture in the public folder, such as 'smart-queue.png'.
   * `demo` is a web address. While one is empty, the card says it is not ready.
   */
  projects: [
    {
      name: 'Smart Queue',
      kind: 'Mobile app',
      text:
        'Take a ticket on your phone instead of standing in line at places like clinics and banks. ' +
        'Every service has its own queue, and customers, staff and admins each get their own live screen. ' +
        'Built with Flutter and Firebase.',
      image: '',
      demo: '',
      source: 'https://github.com/TesheBizu/smart_queue_app',
    },
    {
      name: 'Book Shopping System',
      kind: 'Desktop app, team project',
      text:
        'Customers search for books, save a wishlist and check out from a cart. ' +
        'Staff manage the books, orders and customers, and see the revenue. ' +
        'Built as a team with C#, .NET and SQL Server.',
      image: '',
      demo: '',
      source: 'https://github.com/TesheBizu/Bookshop',
    },
  ],
  /** In time order. Only `what` is needed */
  experience: [
    {
      what: 'Starting out',
      text: 'This is when I started building real-world projects, for mobile, desktop and web.',
    },
    {
      what: 'Internship',
      when: '8 July to 31 August 2026',
      role: 'MERN stack developer',
      company: { name: 'Askuala Link', link: 'https://askualalink.com/' },
      text:
        'During my internship I built an Event Management System ' +
        'with MongoDB, Express, React and Node.js.',
    },
    { what: 'GC' },
  ] as Milestone[],
  contact: 'I’m open to work. If you have a role or a project in mind, send me an email.',
};
