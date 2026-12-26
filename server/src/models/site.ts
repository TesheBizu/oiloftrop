/**
 * models/site.ts
 *
 * Everything on the site that exists once: Home, About, Contact and the footer.
 * The fixed id means there can only ever be one of these documents.
 */
import { model, Schema } from 'mongoose';

export const SITE_ID = 'site';

const statSchema = new Schema(
  {
    value: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const siteSchema = new Schema(
  {
    _id: { type: String, default: SITE_ID, enum: [SITE_ID] },
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    homeDescription: { type: String, default: '', trim: true },
    stats: { type: [statSchema], default: [] },
    department: { type: String, default: '', trim: true },
    aboutDescription: { type: String, default: '', trim: true },
    /** Addresses of files. Empty means there is none yet */
    photo: { type: String, default: '', trim: true },
    resume: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    telegram: { type: String, default: '', trim: true },
    linkedin: { type: String, default: '', trim: true },
    github: { type: String, default: '', trim: true },
    footer: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'site' },
);

export const Site = model('Site', siteSchema);
