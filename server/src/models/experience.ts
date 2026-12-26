/**
 * models/experience.ts
 *
 * One experience card. Dates are plain days (2026-07-08), so they never shift
 * with the visitor's time zone. An empty `end` means it is still going on.
 */
import { model, Schema } from 'mongoose';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const experienceSchema = new Schema(
  {
    company: { type: String, required: true, trim: true },
    companyLink: { type: String, default: '', trim: true },
    logo: { type: String, default: '', trim: true },
    role: { type: String, required: true, trim: true },
    start: { type: String, required: true, match: DAY },
    end: { type: String, default: '', validate: (day: string) => day === '' || DAY.test(day) },
    description: { type: String, default: '', trim: true },
    stacks: { type: [String], default: [] },
    order: { type: Number, default: 0 },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Experience = model('Experience', experienceSchema);
