import { ArrowLeftIcon } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetBidderProfileQuery } from '@/features/bids/bidsApi';
import { ProfileView } from './ProfilePage';

/**
 * A bidder's public profile, for the employer (/freelancers/:id). The API shows it only
 * while this freelancer has a bid (not withdrawn) on one of the employer's jobs (D-015).
 */
export default function FreelancerProfilePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: freelancer, isLoading, isError } = useGetBidderProfileQuery(id);

  // key 'default' = the first page of this tab (opened in a new tab): no page of ours to go back to.
  const goBack = () => (location.key === 'default' ? navigate('/my-jobs') : navigate(-1));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <button
        type="button"
        onClick={goBack}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Back
      </button>

      {isLoading ? (
        <Skeleton className="h-80 w-full rounded-xl" />
      ) : isError || !freelancer ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <p className="font-medium">This profile isn’t available.</p>
          <p className="text-sm text-muted-foreground">
            You can only see freelancers who bid on your jobs.
          </p>
          <Button asChild variant="outline">
            <Link to="/my-jobs">Back to my jobs</Link>
          </Button>
        </div>
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Freelancer profile</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              You can see this because they bid on one of your jobs.
            </p>
          </div>
          <Card>
            <CardContent className="pt-6">
              <ProfileView user={freelancer} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
