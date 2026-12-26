/**
 * models/skill.ts
 *
 * One tool or technology. `years`, `level` and `status` stay empty until they
 * are filled in, so the site never shows a guess.
 */
import { model, Schema } from 'mongoose';

const skillSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    category: { type: String, required: true, trim: true },
    logo: { type: String, default: '', trim: true },
    /** The brand's own colour. Empty means the site picks a neutral one */
    colour: { type: String, default: '', match: /^(#[0-9a-f]{6})?$/i },
    description: { type: String, default: '', trim: true },
    years: { type: Number, default: null, min: 0 },
    level: { type: String, default: '', enum: ['', 'beginner', 'intermediate', 'advanced'] },
    status: { type: String, default: '', enum: ['', 'learning', 'production'] },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Skill = model('Skill', skillSchema);
