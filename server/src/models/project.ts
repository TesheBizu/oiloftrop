/**
 * models/project.ts
 *
 * One project card. A project with no filter shows only under "All".
 */
import { model, Schema } from 'mongoose';

const projectSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    kind: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    image: { type: String, default: '', trim: true },
    demo: { type: String, default: '', trim: true },
    source: { type: String, default: '', trim: true },
    filters: { type: [{ type: String, enum: ['mpern', 'webapp', 'mobile'] }], default: [] },
    stacks: { type: [String], default: [] },
    order: { type: Number, default: 0 },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Project = model('Project', projectSchema);
