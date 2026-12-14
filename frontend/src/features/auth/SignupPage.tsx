import { BriefcaseIcon, EyeIcon, EyeOffIcon, LaptopIcon } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useAppDispatch } from '@/app/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { ApiError } from '@/lib/axios';
import { authApi, useSignupMutation, type SignupRequest } from './authApi';
import { loggedIn } from './authSlice';

const ROLES = [
  {
    value: 'FREELANCER',
    title: 'Freelancer',
    text: 'Find projects and get paid',
    icon: LaptopIcon,
  },
  { value: 'EMPLOYER', title: 'Employer', text: 'Post projects and hire', icon: BriefcaseIcon },
] as const;

export default function SignupPage() {
  const dispatch = useAppDispatch();
  const [searchParams] = useSearchParams();
  const [signup, { isLoading }] = useSignupMutation();
  const [showPassword, setShowPassword] = useState(false);

  // The landing page links to /signup?role=FREELANCER or ?role=EMPLOYER.
  const roleFromLink = searchParams.get('role');
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SignupRequest>({
    defaultValues: {
      role: roleFromLink === 'FREELANCER' || roleFromLink === 'EMPLOYER' ? roleFromLink : undefined,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const { accessToken, user } = await signup(values).unwrap();
      dispatch(authApi.util.upsertQueryData('getMe', undefined, user));
      dispatch(loggedIn(accessToken)); // GuestRoute now redirects to the dashboard
      toast.success(`Welcome to FreelanceHub, ${user.fullName.split(' ')[0]}!`);
    } catch (error) {
      const { message, fieldErrors } = error as ApiError;
      const fields = Object.keys(fieldErrors) as (keyof SignupRequest)[];
      fields.forEach((field) => setError(field, { message: fieldErrors[field] }));
      if (fields.length === 0) toast.error(message);
    }
  });

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted-foreground">Free to join. Takes less than a minute.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label>I want to join as</Label>
          <Controller
            control={control}
            name="role"
            rules={{ required: 'Choose Freelancer or Employer' }}
            render={({ field }) => (
              <RadioGroup
                value={field.value ?? ''}
                onValueChange={field.onChange}
                className="grid grid-cols-2 gap-3"
              >
                {ROLES.map(({ value, title, text, icon: Icon }) => (
                  <Label
                    key={value}
                    htmlFor={`role-${value}`}
                    className="flex cursor-pointer flex-col items-start gap-1 rounded-xl border p-4 transition-colors hover:bg-muted/50 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon className="size-5 text-primary" />
                      <RadioGroupItem id={`role-${value}`} value={value} />
                    </div>
                    <span className="mt-2 font-medium">{title}</span>
                    <span className="text-xs font-normal text-muted-foreground">{text}</span>
                  </Label>
                ))}
              </RadioGroup>
            )}
          />
          {errors.role && <p className="text-sm text-destructive">{errors.role.message}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            autoComplete="name"
            placeholder="Asha Patel"
            aria-invalid={!!errors.fullName}
            {...register('fullName', {
              required: 'Full name is required',
              validate: (v) => v.trim().length >= 2 || 'Full name must be at least 2 characters',
            })}
          />
          {errors.fullName && <p className="text-sm text-destructive">{errors.fullName.message}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={!!errors.email}
            {...register('email', {
              required: 'Email is required',
              pattern: {
                value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                message: 'Enter a valid email address',
              },
            })}
          />
          {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className="pr-10"
              aria-invalid={!!errors.password}
              {...register('password', {
                required: 'Password is required',
                minLength: { value: 8, message: 'Password must be at least 8 characters' },
                // bcrypt only uses the first 72 bytes of a password.
                validate: (v) => new TextEncoder().encode(v).length <= 72 || 'Password is too long',
              })}
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
            </button>
          </div>
          {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
          {isLoading ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Log in
        </Link>
      </p>
    </>
  );
}
