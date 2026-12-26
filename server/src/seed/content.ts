/**
 * seed/content.ts
 *
 * The first content of the site. It is used once, to fill an empty database.
 * After that, the database is what counts and changing this file changes nothing.
 * Empty values are facts that are still missing.
 */
export const site = {
  name: 'Teshome Bizuayehu',
  role: 'Full-stack Developer',
  homeDescription:
    'I build responsive web and mobile apps, from the database to the screen, ' +
    'and front-end work is my strongest side.',
  stats: [
    { value: '2+', label: 'years of building' },
    { value: '15+', label: 'techs' },
    { value: '5+', label: 'projects' },
  ],
  department: 'Information Systems',
  aboutDescription:
    'I’m a full-stack developer and a fourth-year Information Systems student at Bahir Dar University. ' +
    'In the summer of 2026 I was an intern at Askuala Link, where I built an Event Management System. ' +
    'Now I’m building projects alongside my studies.',
  photo: '',
  resume: '/Teshome-Bizuayehu-CV.pdf',
  email: 'teshelin7@gmail.com',
  phone: '+251988044439',
  telegram: '',
  linkedin: 'https://linkedin.com/in/teshome-bizuayehu',
  github: 'https://github.com/TesheBizu',
  footer: '',
};

export const skills = [
  { name: 'React', category: 'Frontend', colour: '#61DAFB' },
  { name: 'Tailwind CSS', category: 'Frontend', colour: '#06B6D4' },
  { name: 'JavaScript', category: 'Frontend', colour: '#F7DF1E' },
  { name: 'HTML', category: 'Frontend', colour: '#E34F26' },
  { name: 'CSS', category: 'Frontend', colour: '#663399' },
  { name: 'C#', category: 'Backend', colour: '#68217A' },
  { name: '.NET', category: 'Backend', colour: '#512BD4' },
  { name: 'Node.js', category: 'Backend', colour: '#5FA04E' },
  { name: 'Express', category: 'Backend', colour: '#0A0A0A' },
  { name: 'PHP', category: 'Backend', colour: '#777BB4' },
  { name: 'Java', category: 'Backend', colour: '#EA2D2E' },
  { name: 'MySQL', category: 'Database', colour: '#4479A1' },
  { name: 'SQL Server', category: 'Database', colour: '#EE352C' },
  { name: 'PostgreSQL', category: 'Database', colour: '#4169E1' },
  { name: 'MongoDB', category: 'Database', colour: '#47A248' },
  { name: 'Firebase', category: 'Database', colour: '#DD2C00' },
  { name: 'Flutter', category: 'Mobile', colour: '#02569B' },
  { name: 'Dart', category: 'Mobile', colour: '#0175C2' },
  { name: 'Riverpod', category: 'Mobile', colour: '' },
  { name: 'Git', category: 'Workflow', colour: '#F03C2E' },
  { name: 'GitHub', category: 'Workflow', colour: '#181717' },
  { name: 'Docker', category: 'Workflow', colour: '#2496ED' },
];

export const projects = [
  {
    title: 'Smart Queue',
    kind: 'Mobile app',
    description:
      'Take a ticket on your phone instead of standing in line at places like clinics and banks. ' +
      'Every service has its own queue, and customers, staff and admins each get their own live screen.',
    source: 'https://github.com/TesheBizu/smart_queue_app',
    filters: ['mobile'],
    stacks: ['Flutter', 'Firebase', 'Riverpod'],
  },
  {
    title: 'Book Shopping System',
    kind: 'Desktop app, team project',
    description:
      'Customers search for books, save a wishlist and check out from a cart. ' +
      'Staff manage the books, orders and customers, and see the revenue.',
    source: 'https://github.com/TesheBizu/Bookshop',
    filters: [],
    stacks: ['C#', '.NET', 'SQL Server'],
  },
];

export const experiences = [
  {
    company: 'Askuala Link',
    companyLink: 'https://askualalink.com/',
    role: 'MERN stack developer, intern',
    start: '2026-07-08',
    end: '2026-08-31',
    description: 'I was an intern and built an Event Management System.',
    stacks: ['MongoDB', 'Express', 'React', 'Node.js'],
  },
];
