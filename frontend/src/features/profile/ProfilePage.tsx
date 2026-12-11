import { ExternalLinkIcon, MapPinIcon, PencilIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { getInitials, ImageUpload, showFormErrors } from '@/components/shared';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  useGetMeQuery,
  useUpdateEmployerProfileMutation,
  useUpdateFreelancerProfileMutation,
  type EmployerProfile,
  type FreelancerProfile,
  type User,
} from '@/features/auth/authApi';
import { getCloudinaryThumbnail } from '@/lib/utils';

/** "react, Node ,react" → ["react", "node"] (the API also cleans them). */
const splitSkills = (text: string) => [
  ...new Set(
    text
      .split(',')
      .map((skill) => skill.trim().toLowerCase())
      .filter(Boolean),
  ),
];

/** One link per line → array. */
const splitLines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

// ---------- View mode ----------

/** A titled block in the view; shows a grey "nothing yet" text when empty. */
function Section({
  title,
  isEmpty,
  children,
}: {
  title: string;
  isEmpty: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      {isEmpty ? <p className="text-sm text-muted-foreground italic">Not added yet.</p> : children}
    </div>
  );
}

/** What ProfileView shows. A bidder's profile (for employers) has no email and no Stripe fields. */
interface ProfileViewData {
  fullName: string;
  avatarUrl: string | null;
  email?: string;
  freelancerProfile: Pick<
    FreelancerProfile,
    'bio' | 'skills' | 'portfolioLinks' | 'location'
  > | null;
  employerProfile?: EmployerProfile | null;
}

/** The read-only profile. Used here (your own) and by FreelancerProfilePage (a bidder's). */
export function ProfileView({ user }: { user: ProfileViewData }) {
  const freelancer = user.freelancerProfile;
  const employer = user.employerProfile;
  const location = freelancer?.location || employer?.location;
  const bio = freelancer?.bio || employer?.bio || '';

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-5">
        <Avatar className="size-24">
          {user.avatarUrl && (
            <AvatarImage src={getCloudinaryThumbnail(user.avatarUrl, 192, 192)} alt="" />
          )}
          <AvatarFallback className="bg-primary/10 text-2xl font-semibold text-primary">
            {getInitials(user.fullName)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 space-y-1">
          <p className="text-xl font-semibold">{user.fullName}</p>
          {employer?.companyName && <p className="text-muted-foreground">{employer.companyName}</p>}
          {location && (
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPinIcon className="size-4" /> {location}
            </p>
          )}
          {user.email && <p className="text-sm text-muted-foreground">{user.email}</p>}
        </div>
      </div>

      <Section title="About" isEmpty={!bio}>
        <p className="leading-relaxed whitespace-pre-line">{bio}</p>
      </Section>

      {freelancer && (
        <>
          <Section title="Skills" isEmpty={freelancer.skills.length === 0}>
            <div className="flex flex-wrap gap-1.5">
              {freelancer.skills.map((skill) => (
                <Badge key={skill} variant="secondary">
                  {skill}
                </Badge>
              ))}
            </div>
          </Section>

          <Section title="Portfolio" isEmpty={freelancer.portfolioLinks.length === 0}>
            <ul className="space-y-1">
              {freelancer.portfolioLinks.map((link) => (
                <li key={link}>
                  {/* Links were checked by the API to be http(s) only. */}
                  <a
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                  >
                    {link} <ExternalLinkIcon className="size-3" />
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </div>
  );
}

// ---------- Edit mode ----------

/** Photo upload at the top of both forms. */
function PhotoField({
  user,
  value,
  onChange,
  error,
}: {
  user: User;
  value: string | null;
  onChange: (url: string | null) => void;
  error?: string;
}) {
  return (
    <div className="space-y-2">
      <Label>Profile photo</Label>
      <ImageUpload
        kind="avatar"
        value={value}
        onChange={onChange}
        fallback={
          <span className="text-2xl font-semibold text-primary">{getInitials(user.fullName)}</span>
        }
      />
      <FieldError message={error} />
    </div>
  );
}

function FormButtons({ isSaving, onCancel }: { isSaving: boolean; onCancel: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" disabled={isSaving}>
        {isSaving ? 'Saving…' : 'Save profile'}
      </Button>
    </div>
  );
}

interface FreelancerForm {
  avatarUrl: string | null;
  bio: string;
  skillsText: string;
  linksText: string;
  location: string;
}

function FreelancerProfileForm({ user, onDone }: { user: User; onDone: () => void }) {
  const [updateProfile, { isLoading }] = useUpdateFreelancerProfileMutation();
  const profile = user.freelancerProfile;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FreelancerForm>({
    defaultValues: {
      avatarUrl: user.avatarUrl,
      bio: profile?.bio ?? '',
      skillsText: profile?.skills.join(', ') ?? '',
      linksText: profile?.portfolioLinks.join('\n') ?? '',
      location: profile?.location ?? '',
    },
  });
  const skillsPreview = splitSkills(useWatch({ control, name: 'skillsText' }));

  const onSubmit = handleSubmit(async ({ avatarUrl, bio, skillsText, linksText, location }) => {
    try {
      await updateProfile({
        avatarUrl,
        bio,
        location,
        skills: splitSkills(skillsText),
        portfolioLinks: splitLines(linksText),
      }).unwrap();
      toast.success('Profile saved');
      onDone();
    } catch (error) {
      showFormErrors(error, setError, { skills: 'skillsText', portfolioLinks: 'linksText' });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <Controller
        control={control}
        name="avatarUrl"
        render={({ field }) => (
          <PhotoField
            user={user}
            value={field.value}
            onChange={field.onChange}
            error={errors.avatarUrl?.message}
          />
        )}
      />

      <div className="space-y-2">
        <Label htmlFor="bio">Bio</Label>
        <Textarea
          id="bio"
          rows={5}
          placeholder="What do you do best? Which projects have you built?"
          aria-invalid={!!errors.bio}
          {...register('bio', {
            validate: (v) => v.trim().length >= 20 || 'Bio must be at least 20 characters',
          })}
        />
        <FieldError message={errors.bio?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="skills">Skills</Label>
        <Input
          id="skills"
          placeholder="react, node, figma"
          aria-invalid={!!errors.skillsText}
          {...register('skillsText', {
            validate: (v) => {
              const count = splitSkills(v).length;
              if (count === 0) return 'Add at least one skill';
              return count <= 15 || 'Add at most 15 skills';
            },
          })}
        />
        <p className="text-xs text-muted-foreground">
          Separate skills with commas. Employers search for exact skills.
        </p>
        {skillsPreview.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {skillsPreview.map((skill) => (
              <Badge key={skill} variant="secondary">
                {skill}
              </Badge>
            ))}
          </div>
        )}
        <FieldError message={errors.skillsText?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="links">Portfolio links (optional)</Label>
        <Textarea
          id="links"
          rows={3}
          placeholder={'https://github.com/you\nhttps://your-site.com'}
          aria-invalid={!!errors.linksText}
          {...register('linksText', {
            validate: (v) => splitLines(v).length <= 5 || 'Add at most 5 links',
          })}
        />
        <p className="text-xs text-muted-foreground">One link per line, up to 5.</p>
        <FieldError message={errors.linksText?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="location">Location</Label>
        <Input
          id="location"
          placeholder="Austin, TX"
          aria-invalid={!!errors.location}
          {...register('location', {
            validate: (v) => v.trim().length >= 2 || 'Location is required',
          })}
        />
        <FieldError message={errors.location?.message} />
      </div>

      <FormButtons isSaving={isLoading} onCancel={onDone} />
    </form>
  );
}

interface EmployerForm {
  avatarUrl: string | null;
  companyName: string;
  bio: string;
  location: string;
}

function EmployerProfileForm({ user, onDone }: { user: User; onDone: () => void }) {
  const [updateProfile, { isLoading }] = useUpdateEmployerProfileMutation();
  const profile = user.employerProfile;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EmployerForm>({
    defaultValues: {
      avatarUrl: user.avatarUrl,
      companyName: profile?.companyName ?? '',
      bio: profile?.bio ?? '',
      location: profile?.location ?? '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updateProfile(values).unwrap();
      toast.success('Profile saved');
      onDone();
    } catch (error) {
      showFormErrors(error, setError);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <Controller
        control={control}
        name="avatarUrl"
        render={({ field }) => (
          <PhotoField
            user={user}
            value={field.value}
            onChange={field.onChange}
            error={errors.avatarUrl?.message}
          />
        )}
      />

      <div className="space-y-2">
        <Label htmlFor="companyName">Company name (optional)</Label>
        <Input id="companyName" placeholder="Kumar Digital" {...register('companyName')} />
        <FieldError message={errors.companyName?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="bio">About you or your company</Label>
        <Textarea
          id="bio"
          rows={5}
          placeholder="What do you build? What kind of freelancers do you hire?"
          aria-invalid={!!errors.bio}
          {...register('bio', {
            validate: (v) => v.trim().length >= 20 || 'Bio must be at least 20 characters',
          })}
        />
        <FieldError message={errors.bio?.message} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="location">Location</Label>
        <Input
          id="location"
          placeholder="Denver, CO"
          aria-invalid={!!errors.location}
          {...register('location', {
            validate: (v) => v.trim().length >= 2 || 'Location is required',
          })}
        />
        <FieldError message={errors.location?.message} />
      </div>

      <FormButtons isSaving={isLoading} onCancel={onDone} />
    </form>
  );
}

// ---------- Page ----------

/** /profile shows the profile; /profile?edit=true shows the form (the avatar menu links there). */
export default function ProfilePage() {
  const { data: user } = useGetMeQuery();
  const [searchParams, setSearchParams] = useSearchParams();
  const isEditing = searchParams.get('edit') === 'true';
  const stopEditing = () => setSearchParams({}, { replace: true });

  if (!user) return null; // ProtectedRoute loads the user first

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {isEditing ? 'Edit profile' : 'Your profile'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {user.role === 'FREELANCER'
              ? 'Employers see this when you bid on their jobs.'
              : 'Freelancers see this on every job you post.'}
          </p>
        </div>
        {!isEditing && (
          <Button variant="outline" onClick={() => setSearchParams({ edit: 'true' })}>
            <PencilIcon /> Edit profile
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="pt-6">
          {!isEditing ? (
            <ProfileView user={user} />
          ) : user.role === 'FREELANCER' ? (
            <FreelancerProfileForm user={user} onDone={stopEditing} />
          ) : (
            <EmployerProfileForm user={user} onDone={stopEditing} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
