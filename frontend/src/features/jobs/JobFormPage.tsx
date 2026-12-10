import { ArrowLeftIcon } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ImageUpload, showFormErrors } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useGetMeQuery } from '@/features/auth/authApi';
import {
  JOB_CATEGORIES,
  useCreateJobMutation,
  useGetJobQuery,
  useUpdateJobMutation,
  type Job,
  type JobCategory,
} from './jobsApi';

interface JobForm {
  imageUrl: string | null;
  title: string;
  category: JobCategory | '';
  skillsText: string;
  description: string;
  budget: string; // dollars, as typed; sent to the API as whole cents
}

/** "react, Node ,react" → ["react", "node"] (the API also cleans them). */
const splitSkills = (text: string) => [
  ...new Set(
    text
      .split(',')
      .map((skill) => skill.trim().toLowerCase())
      .filter(Boolean),
  ),
];

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

/** The form itself. `job` is given when editing, so the fields start filled in. */
function JobFormFields({ job }: { job?: Job }) {
  const navigate = useNavigate();
  const [createJob, { isLoading: isCreating }] = useCreateJobMutation();
  const [updateJob, { isLoading: isUpdating }] = useUpdateJobMutation();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<JobForm>({
    defaultValues: {
      imageUrl: job?.imageUrl ?? null,
      title: job?.title ?? '',
      category: job?.category ?? '',
      skillsText: job?.skills.join(', ') ?? '',
      description: job?.description ?? '',
      budget: job ? String(job.budgetCents / 100) : '',
    },
  });

  const onSubmit = handleSubmit(
    async ({ imageUrl, title, category, skillsText, description, budget }) => {
      const data = {
        imageUrl,
        title,
        description,
        category: category as JobCategory,
        skills: splitSkills(skillsText),
        budgetCents: Math.round(Number(budget) * 100), // $800.50 → 80050 cents
      };
      try {
        const saved = job
          ? await updateJob({ id: job.id, data }).unwrap()
          : await createJob(data).unwrap();
        toast.success(job ? 'Job updated' : 'Job posted');
        navigate(`/jobs/${saved.id}`);
      } catch (error) {
        showFormErrors(error, setError, { skills: 'skillsText', budgetCents: 'budget' });
      }
    },
  );

  const skillsPreview = splitSkills(useWatch({ control, name: 'skillsText' }));
  const isSaving = isCreating || isUpdating;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <Card>
        <CardContent className="space-y-6 pt-6">
          <div className="space-y-2">
            <Label>Cover image (optional)</Label>
            <Controller
              control={control}
              name="imageUrl"
              render={({ field }) => (
                <ImageUpload kind="job" value={field.value} onChange={field.onChange} />
              )}
            />
            <FieldError message={errors.imageUrl?.message} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              placeholder="Build a React landing page for a SaaS product"
              aria-invalid={!!errors.title}
              {...register('title', {
                validate: (v) => {
                  const length = v.trim().length;
                  if (length < 10) return 'Title must be at least 10 characters';
                  return length <= 120 || 'Title must be at most 120 characters';
                },
              })}
            />
            <FieldError message={errors.title?.message} />
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Controller
                control={control}
                name="category"
                rules={{ required: 'Choose a category' }}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="category"
                      className="w-full"
                      aria-invalid={!!errors.category}
                    >
                      <SelectValue placeholder="Choose a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(JOB_CATEGORIES).map(([value, { label }]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError message={errors.category?.message} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="budget">Fixed budget (USD)</Label>
              <div className="relative">
                <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                  $
                </span>
                <Input
                  id="budget"
                  type="number"
                  inputMode="decimal"
                  min={5}
                  step="0.01"
                  placeholder="800"
                  className="pl-7"
                  aria-invalid={!!errors.budget}
                  {...register('budget', {
                    validate: (v) => {
                      const dollars = Number(v);
                      if (!v || Number.isNaN(dollars)) return 'Budget is required';
                      if (dollars < 5) return 'Budget must be at least $5';
                      return dollars <= 100_000 || 'Budget must be at most $100,000';
                    },
                  })}
                />
              </div>
              <FieldError message={errors.budget?.message} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="skills">Required skills</Label>
            <Input
              id="skills"
              placeholder="react, tailwind, typescript"
              aria-invalid={!!errors.skillsText}
              {...register('skillsText', {
                validate: (v) => {
                  const count = splitSkills(v).length;
                  if (count === 0) return 'Add at least one skill';
                  return count <= 10 || 'Add at most 10 skills';
                },
              })}
            />
            <p className="text-xs text-muted-foreground">
              Separate skills with commas. Freelancers search for these.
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
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              rows={8}
              placeholder="What needs to be built? What does “done” look like? Add links to examples if you have them."
              aria-invalid={!!errors.description}
              {...register('description', {
                validate: (v) => {
                  const length = v.trim().length;
                  if (length < 50) return 'Description must be at least 50 characters';
                  return length <= 5000 || 'Description must be at most 5000 characters';
                },
              })}
            />
            <FieldError message={errors.description?.message} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button asChild variant="ghost">
          <Link to={job ? `/jobs/${job.id}` : '/my-jobs'}>Cancel</Link>
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? 'Saving…' : job ? 'Save changes' : 'Post job'}
        </Button>
      </div>
    </form>
  );
}

/** /jobs/new (post) and /jobs/:id/edit (edit): the same page. */
export default function JobFormPage() {
  const { id } = useParams();
  const { data: user } = useGetMeQuery();
  const { data: job, isLoading, isError } = useGetJobQuery(id ?? '', { skip: !id });
  const isEdit = Boolean(id);

  let content;
  if (!isEdit) {
    content = <JobFormFields />;
  } else if (isLoading) {
    content = <Skeleton className="h-[32rem] w-full rounded-xl" />;
  } else if (isError || !job || job.employerId !== user?.id) {
    content = <p className="text-muted-foreground">This job doesn’t exist.</p>;
  } else if (job.status !== 'OPEN') {
    content = <p className="text-muted-foreground">Only open jobs can be edited.</p>;
  } else {
    content = <JobFormFields job={job} />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          to={isEdit ? `/jobs/${id}` : '/my-jobs'}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" /> Back
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {isEdit ? 'Edit job' : 'Post a job'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isEdit
            ? 'You can edit a job until you hire someone.'
            : 'Describe the work clearly. Freelancers bid a price and a delivery time.'}
        </p>
      </div>
      {content}
    </div>
  );
}
