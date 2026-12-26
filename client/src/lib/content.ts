/**
 * lib/content.ts
 *
 * What the public site shows, as GET /api/content sends it. A copy is saved with
 * the site (content/saved.json), so the page never waits for the server and still
 * works when the server is down.
 */
import { useEffect, useState } from 'react';
import savedContent from '../content/saved.json';
import { api } from './api';

export interface SiteContent {
  name: string;
  role: string;
  homeDescription: string;
  stats: { value: string; label: string }[];
  department: string;
  aboutDescription: string;
  photo: string;
  resume: string;
  email: string;
  phone: string;
  telegram: string;
  linkedin: string;
  github: string;
  footer: string;
}

export interface Content {
  site: SiteContent;
}

/** The saved copy first, then the latest content as soon as the server answers */
export function useContent(): Content {
  const [content, setContent] = useState<Content>(savedContent);

  useEffect(() => {
    let cancelled = false;
    api<Content>('/content')
      .then((latest) => { if (!cancelled) setContent(latest); })
      .catch(() => undefined); // the saved copy stays
    return () => { cancelled = true; };
  }, []);

  return content;
}

/** The address of a file: from the public folder ("/cv.pdf") or from the web */
export function fileUrl(address: string): string {
  return address.startsWith('/') ? import.meta.env.BASE_URL + address.slice(1) : address;
}
