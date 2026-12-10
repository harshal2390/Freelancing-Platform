import { z } from 'zod';
import { env } from '../config/env';

/**
 * An image URL from our own Cloudinary account (D-014), or null for "no image".
 * Other URLs are rejected, so nobody can save a link to some other website as an image.
 * Also used by job.validator.ts.
 */
export const imageUrlField = z
  .string()
  .trim()
  .max(500)
  .refine((url) => url.startsWith(`https://res.cloudinary.com/${env.cloudinary.cloudName}/`), {
    error: 'Upload the image again',
  })
  .nullable()
  .default(null);

/** Skills are saved trimmed, lowercase and without duplicates, so search can match them exactly. */
export function skillsField(max: number) {
  return z
    .array(
      z.string().trim().toLowerCase().min(1).max(30, { error: 'A skill is at most 30 characters' }),
      {
        error: 'Add at least one skill',
      },
    )
    .min(1, { error: 'Add at least one skill' })
    .max(max, { error: `Add at most ${max} skills` })
    .transform((skills) => [...new Set(skills)]);
}

const bioField = z
  .string({ error: 'Bio is required' })
  .trim()
  .min(20, { error: 'Bio must be at least 20 characters' })
  .max(2000, { error: 'Bio must be at most 2000 characters' });

const locationField = z
  .string({ error: 'Location is required' })
  .trim()
  .min(2, { error: 'Location is required' })
  .max(100, { error: 'Location must be at most 100 characters' });

const linkField = z
  .string()
  .trim()
  .pipe(z.url({ protocol: /^https?$/, error: 'Enter a full link, e.g. https://github.com/you' }));

// Every field is required here, so a saved freelancer profile is always "complete" (spec §3.2).
export const freelancerProfileSchema = z.object({
  avatarUrl: imageUrlField,
  bio: bioField,
  skills: skillsField(15),
  portfolioLinks: z.array(linkField).max(5, { error: 'Add at most 5 links' }).default([]),
  location: locationField,
});

export const employerProfileSchema = z.object({
  avatarUrl: imageUrlField,
  companyName: z
    .string()
    .trim()
    .max(100, { error: 'Company name must be at most 100 characters' })
    .optional()
    .transform((name) => name || null), // "" → null
  bio: bioField,
  location: locationField,
});

export type FreelancerProfileInput = z.infer<typeof freelancerProfileSchema>;
export type EmployerProfileInput = z.infer<typeof employerProfileSchema>;
