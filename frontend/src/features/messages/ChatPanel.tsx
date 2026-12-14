import { LockIcon, MessageSquareIcon, SendIcon } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useLocation } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  CONTRACT_STATUSES,
  getOtherPartyName,
  type Contract,
} from '@/features/contracts/contractsApi';
import type { ApiError } from '@/lib/axios';
import { cn } from '@/lib/utils';
import {
  formatMessageTime,
  MAX_MESSAGE_LENGTH,
  useGetMessagesQuery,
  useMarkMessagesReadMutation,
  useSendMessageMutation,
} from './messagesApi';

/**
 * The chat on the contract page (spec §3.10, D-019). Who calls whom when you send a message:
 * 1. This panel loads the messages: GET /api/messages?contractId=… (getMessages).
 * 2. You press Enter or Send: POST /api/messages (sendMessage). The backend checks that you
 *    are on the contract and that it isn't closed, then saves the message.
 * 3. The backend rings both people over Socket.IO: `message:new { contractId }`, no text.
 * 4. AppLayout hears the ring (in every open tab of both people) and invalidates this chat's
 *    'Message' tag, so step 1 runs again and the new message appears.
 * 5. The receiver's chat now shows an unread message from the other person, so it calls
 *    POST /api/messages/read (markMessagesRead), and their Messages page count goes down.
 * This file has no socket code: it only reads and sends over the normal API.
 */
export default function ChatPanel({
  contract,
  isEmployer,
}: {
  contract: Contract;
  isEmployer: boolean;
}) {
  const myId = isEmployer ? contract.employerId : contract.freelancerId;
  const otherName = getOtherPartyName(contract, isEmployer);
  const isClosed = contract.status === 'COMPLETED' || contract.status === 'CANCELLED';
  const { data: messages, isLoading, isError, refetch } = useGetMessagesQuery(contract.id);
  const [sendMessage, { isLoading: isSending }] = useSendMessageMutation();
  const [markMessagesRead] = useMarkMessagesReadMutation();
  const [text, setText] = useState('');
  const cardRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();

  // Opened from the Messages page (/contracts/:id#chat): bring the chat into view. The
  // router doesn't scroll to #chat by itself.
  useEffect(() => {
    if (hash === '#chat') cardRef.current?.scrollIntoView({ block: 'start' });
  }, [hash]);

  // Show the newest message: scroll to the bottom whenever the list changes.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  // Opening the chat marks the other person's messages read (spec §3.10, step 5 above).
  // Keyed on their newest unread message, so it runs again when a new one arrives while the
  // chat is open (this list keeps the old read_at values until it fetches again).
  const lastUnreadId = messages?.findLast(
    (message) => message.senderId !== myId && !message.readAt,
  )?.id;
  useEffect(() => {
    if (lastUnreadId) void markMessagesRead(contract.id);
  }, [lastUnreadId, contract.id, markMessagesRead]);

  const length = text.trim().length; // the backend trims too, then checks 1-2000
  const isTooLong = length > MAX_MESSAGE_LENGTH;
  const canSend = length > 0 && !isTooLong && !isSending;

  const send = async () => {
    if (!canSend) return;
    const sentText = text;
    setText(''); // clear the box at once, like other chat apps
    try {
      await sendMessage({ contractId: contract.id, text: sentText }).unwrap();
    } catch (error) {
      setText((current) => current || sentText); // give the text back, unless you typed a new one
      toast.error((error as ApiError).message);
    }
  };

  // Enter sends, Shift+Enter adds a new line. Not while an input method (e.g. Japanese) is
  // still composing a word: there Enter picks the word.
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <Card ref={cardRef} id="chat" className="scroll-mt-20">
      <CardHeader className="border-b">
        <CardTitle>Chat with {otherName}</CardTitle>
        <CardDescription>
          Only you and {otherName} can read this chat, plus an admin if there’s a dispute.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {/* `relative` keeps the hidden "You:" labels (sr-only = absolute) inside this scroll
            box; without it they stick out below the page and make it taller. */}
        <div
          ref={listRef}
          role="log"
          aria-label={`Messages with ${otherName}`}
          className="relative h-96 space-y-3 overflow-y-auto"
        >
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-2/3 rounded-2xl" />
              <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
              <Skeleton className="h-16 w-3/5 rounded-2xl" />
            </div>
          ) : isError && !messages ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
              <p>We couldn’t load the messages.</p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          ) : !messages?.length ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <MessageSquareIcon className="size-8" />
              <p>
                {isClosed
                  ? 'No messages were sent.'
                  : `No messages yet. Say hello to ${otherName}.`}
              </p>
            </div>
          ) : (
            messages.map((message) => {
              const isMine = message.senderId === myId;
              return (
                <div
                  key={message.id}
                  className={cn('flex flex-col gap-1', isMine ? 'items-end' : 'items-start')}
                >
                  {/* Plain text (React escapes it), never rendered as HTML. */}
                  <p
                    className={cn(
                      'max-w-[80%] rounded-2xl px-3 py-2 whitespace-pre-wrap wrap-break-word',
                      isMine
                        ? 'rounded-br-sm bg-primary text-primary-foreground'
                        : 'rounded-bl-sm bg-muted',
                    )}
                  >
                    <span className="sr-only">{isMine ? 'You' : otherName}: </span>
                    {message.text}
                  </p>
                  <span className="px-1 text-xs text-muted-foreground">
                    {formatMessageTime(message.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </CardContent>

      {isClosed ? (
        <CardFooter className="gap-2 text-muted-foreground">
          <LockIcon className="size-4 shrink-0" />
          This contract is {CONTRACT_STATUSES[contract.status].label.toLowerCase()}, so the chat is
          read-only.
        </CardFooter>
      ) : (
        <CardFooter className="flex-col items-stretch gap-2">
          <div className="flex items-end gap-2">
            <Textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={`Message ${otherName}`}
              aria-label={`Message ${otherName}`}
              aria-invalid={isTooLong || undefined}
              className="max-h-40 min-h-9 resize-none bg-background"
            />
            <Button
              size="icon-lg"
              onClick={() => void send()}
              disabled={!canSend}
              aria-label="Send message"
            >
              <SendIcon />
            </Button>
          </div>
          {/* The field error goes under the input; the counter counts like the backend. */}
          <div className="flex items-start justify-between gap-3 text-xs text-muted-foreground">
            {isTooLong ? (
              <p className="text-destructive">
                A message can be at most {MAX_MESSAGE_LENGTH} characters
              </p>
            ) : (
              <p>Enter to send, Shift+Enter for a new line</p>
            )}
            <span className={cn('shrink-0 tabular-nums', isTooLong && 'text-destructive')}>
              {length}/{MAX_MESSAGE_LENGTH}
            </span>
          </div>
        </CardFooter>
      )}
    </Card>
  );
}
