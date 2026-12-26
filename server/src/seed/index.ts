/**
 * seed/index.ts
 *
 * npm run seed: checks the connection and fills the collections that are still
 * empty. It never changes or deletes content that is already there, so running
 * it again is safe.
 */
import mongoose from 'mongoose';
import { connectDatabase, explainDatabaseError } from '../config/database.js';
import { Experience } from '../models/experience.js';
import { Project } from '../models/project.js';
import { Site } from '../models/site.js';
import { Skill } from '../models/skill.js';
import { experiences, projects, site, skills } from './content.js';

const inOrder = <T extends object>(items: T[]) => items.map((item, order) => ({ ...item, order }));

const collections = [
  { name: 'site', isEmpty: async () => !(await Site.exists({})), fill: () => Site.create([site]) },
  { name: 'skills', isEmpty: async () => !(await Skill.exists({})), fill: () => Skill.insertMany(inOrder(skills)) },
  {
    name: 'projects',
    isEmpty: async () => !(await Project.exists({})),
    fill: () => Project.insertMany(inOrder(projects)),
  },
  {
    name: 'experiences',
    isEmpty: async () => !(await Experience.exists({})),
    fill: () => Experience.insertMany(inOrder(experiences)),
  },
];

try {
  await connectDatabase();
  console.log('Connected to MongoDB');

  for (const { name, isEmpty, fill } of collections) {
    if (await isEmpty()) {
      const added = await fill();
      console.log(`${name}: added ${added.length}`);
    } else {
      console.log(`${name}: already has content, left as it is`);
    }
  }
} catch (error) {
  console.error(error instanceof mongoose.Error.ValidationError ? error.message : explainDatabaseError(error));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
