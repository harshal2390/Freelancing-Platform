import { ArrowLeftIcon, HandshakeIcon, MapPinIcon, UserIcon, UsersIcon } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { getInitials } from '@/components/shared';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCents, formatTimeAgo, useGetJobQuery } from '@/features/jobs/jobsApi';
import { getCloudinaryThumbnail } from '@/lib/utils';
import { formatDeliveryDays, useGetJobBidsQuery, type JobBid } from './bidsApi';

/** One bid: who sent it, their price and time, the cover message, and a link to their profile. */
function JobBidCard({ bid }: { bid: JobBid }) {
  const { freelancer } = bid;
  const profile = freelancer.freelancerProfile;
  const profileUrl = `/freelancers/${freelancer.id}`;
  const skills = profile?.skills ?? [];

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-11">
              {freelancer.avatarUrl && (
                <AvatarImage src={getCloudinaryThumbnail(freelancer.avatarUrl, 88, 88)} alt="" />
              )}
              <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
                {getInitials(freelancer.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <Link to={profileUrl} className="font-medium hover:text-primary">
                {freelancer.fullName}
              </Link>
              {profile?.location && (
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPinIcon className="size-3" /> {profile.location}
                </p>
              )}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xl font-semibold">{formatCents(bid.priceCents)}</p>
            <p className="text-xs text-muted-foreground">
              in {formatDeliveryDays(bid.deliveryDays)} · sent {formatTimeAgo(bid.createdAt)}
            </p>
          </div>
        </div>

        {skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {skills.slice(0, 3).map((skill) => (
              <Badge key={skill} variant="outline" className="font-normal">
                {skill}
              </Badge>
            ))}
            {skills.length > 3 && (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                +{skills.length - 3}
              </Badge>
            )}
          </div>
        )}

        {/* Plain text (React escapes it), never rendered as HTML. */}
        <p className="text-sm leading-relaxed whitespace-pre-line">{bid.coverMessage}</p>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={profileUrl}>
              <UserIcon /> View profile
            </Link>
          </Button>
          <Button size="sm" disabled>
            <HandshakeIcon /> Hire
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** The bids on one of the employer's jobs (/jobs/:id/bids). Withdrawn bids are not shown. */
export default function JobBidsPage() {
  const { id = '' } = useParams();
  const { data: job, isLoading: isJobLoading, isError: isJobError } = useGetJobQuery(id);
  const { data: bids, isLoading: areBidsLoading, isError: areBidsError } = useGetJobBidsQuery(id);

  if (isJobLoading || areBidsLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-2/3" />
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-48 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  // The API answers 404 when the job doesn't exist or belongs to another employer.
  if (isJobError || areBidsError || !job || !bids) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
        <p className="font-medium">This job doesn’t exist or isn’t yours.</p>
        <Button asChild variant="outline">
          <Link to="/my-jobs">Back to my jobs</Link>
        </Button>
      </div>
    );
  }

  const bidCount = `${bids.length} ${bids.length === 1 ? 'bid' : 'bids'}`;

  return (
    <div className="space-y-6">
      <Link
        to={`/jobs/${job.id}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Back to the job
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Bids on “{job.title}”</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Budget {formatCents(job.budgetCents)} · {bidCount}. Hiring opens in the next update (Slice
          5).
        </p>
      </div>

      {bids.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <UsersIcon className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No bids yet. Freelancers see your job on Find work while it’s open.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {bids.map((bid) => (
            <JobBidCard key={bid.id} bid={bid} />
          ))}
        </div>
      )}
    </div>
  );
}
