/**
 * controllers/content.ts
 *
 * Collects everything the public site shows into one answer. Hidden cards and
 * bookkeeping fields stay on the server.
 */
import type { RequestHandler } from 'express';
import { Experience } from '../models/experience.js';
import { Project } from '../models/project.js';
import { Site, SITE_ID } from '../models/site.js';
import { Skill } from '../models/skill.js';

const PRIVATE_FIELDS = '-__v -createdAt -updatedAt -order -visible';

function withId<T extends { _id: unknown }>({ _id, ...fields }: T) {
  return { id: String(_id), ...fields };
}

export const getContent: RequestHandler = async (_req, res) => {
  const [site, skills, projects, experiences] = await Promise.all([
    Site.findById(SITE_ID).select('-_id -__v -createdAt -updatedAt').lean(),
    Skill.find().sort({ order: 1, _id: 1 }).select(PRIVATE_FIELDS).lean(),
    Project.find({ visible: true }).sort({ order: 1, _id: 1 }).select(PRIVATE_FIELDS).lean(),
    Experience.find({ visible: true }).sort({ order: 1, _id: 1 }).select(PRIVATE_FIELDS).lean(),
  ]);

  if (!site) {
    console.error('The database has no content yet. Run: npm run seed');
    res.status(503).json({ error: 'There is no content yet' });
    return;
  }

  // Ask again on every visit, so a saved change shows on the next page load
  res.set('Cache-Control', 'no-cache');
  res.json({
    site,
    skills: skills.map(withId),
    projects: projects.map(withId),
    experiences: experiences.map(withId),
  });
};
