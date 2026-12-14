import { MessageSquareIcon } from 'lucide-react';
import { Link } from 'react-router';
import { getInitials } from '@/components/shared';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetMeQuery } from '@/features/auth/authApi';
import { CONTRACT_STATUSES, getOtherPartyName } from '@/features/contracts/contractsApi';
import { cn, getCloudinaryThumbnail } from '@/lib/utils';
import { formatMessageTime, useGetConversationsQuery, type Conversation } from './messagesApi';

/** One chat: who, which job, the last message and how many you haven't read. */
function ConversationRow({
  conversation,
  isEmployer,
}: {
  conversation: Conversation;
  isEmployer: boolean;
}) {
  const { lastMessage, unreadCount } = conversation;
  const other = isEmployer ? conversation.freelancer : conversation.employer;
  const myId = isEmployer ? conversation.employerId : conversation.freelancerId;
  const isClosed = conversation.status === 'COMPLETED' || conversation.status === 'CANCELLED';
  const hasUnread = unreadCount > 0;

  return (
    <Link
      to={`/contracts/${conversation.id}#chat`}
      className="flex items-start gap-3 p-4 transition-colors hover:bg-muted/50"
    >
      <Avatar className="size-10">
        {other.avatarUrl && (
          <AvatarImage src={getCloudinaryThumbnail(other.avatarUrl, 80, 80)} alt="" />
        )}
        <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
          {getInitials(other.fullName)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-baseline justify-between gap-3">
          <p className={cn('truncate', hasUnread ? 'font-semibold' : 'font-medium')}>
            {getOtherPartyName(conversation, isEmployer)}
          </p>
          {lastMessage && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatMessageTime(lastMessage.createdAt)}
            </span>
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {conversation.job.title}
          {isClosed && ` · ${CONTRACT_STATUSES[conversation.status].label}`}
        </p>
        <div className="flex items-center justify-between gap-3">
          {/* Plain text (React escapes it); new lines show as spaces in this one-line preview. */}
          <p
            className={cn(
              'truncate text-sm',
              hasUnread ? 'font-medium text-foreground' : 'text-muted-foreground',
            )}
          >
            {lastMessage
              ? `${lastMessage.senderId === myId ? 'You: ' : ''}${lastMessage.text}`
              : 'No messages yet'}
          </p>
          {hasUnread && (
            <Badge className="shrink-0 rounded-full">
              {unreadCount}
              <span className="sr-only"> unread</span>
            </Badge>
          )}
        </div>
      </div>
    </Link>
  );
}

/**
 * The Messages page (/messages, spec §3.10): one chat per contract you're on, the most recent
 * first, with the unread count. A row opens the chat on the contract page.
 * It updates by itself: a ring (AppLayout), sending or reading invalidates 'Conversation'.
 */
export default function MessagesPage() {
  const { data: user } = useGetMeQuery();
  const { data: conversations, isLoading, isError, refetch } = useGetConversationsQuery();
  const isEmployer = user?.role === 'EMPLOYER';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          One chat per contract, the most recent first. Open one to read and reply.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : isError && !conversations ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          <p>We couldn’t load your messages.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : !conversations?.length ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-12 text-center">
          <MessageSquareIcon className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {isEmployer
              ? 'No chats yet. A chat opens when you hire a freelancer.'
              : 'No chats yet. A chat opens when an employer hires you.'}
          </p>
        </div>
      ) : (
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          {conversations.map((conversation) => (
            <ConversationRow
              key={conversation.id}
              conversation={conversation}
              isEmployer={isEmployer}
            />
          ))}
        </div>
      )}
    </div>
  );
}
