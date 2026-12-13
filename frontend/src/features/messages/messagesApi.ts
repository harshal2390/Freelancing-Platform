import { baseApi } from '@/app/api';
import type { Contract } from '@/features/contracts/contractsApi';

/** One chat message (spec §3.10). Plain text: React escapes it, never rendered as HTML. */
export interface Message {
  id: string;
  contractId: string;
  senderId: string;
  text: string;
  readAt: string | null; // null = the other person hasn't opened the chat since it was sent
  createdAt: string;
}

/** One row of the Messages page: a contract, its last message and your unread count. */
export interface Conversation extends Contract {
  lastMessage: Message | null; // null = no messages yet
  unreadCount: number; // the other person's messages you haven't opened yet
}

/** The same limit as the backend (message.validator.ts), counted after trimming spaces. */
export const MAX_MESSAGE_LENGTH = 2000;

/** "10:42" for today, otherwise "11 Dec, 10:42", in the browser's time zone. */
export function formatMessageTime(isoDate: string) {
  const date = new Date(isoDate);
  const isToday = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(
    'en-GB',
    isToday
      ? { timeStyle: 'short' }
      : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
  ).format(date);
}

export const messagesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    // Chat steps 1 and 4 (see ChatPanel.tsx): one contract's messages, oldest first.
    // The doorbell in AppLayout invalidates this contract's 'Message' tag, so it fetches again.
    getMessages: build.query<Message[], string>({
      query: (contractId) => ({ url: '/messages', params: { contractId } }),
      transformResponse: (response: { messages: Message[] }) => response.messages,
      providesTags: (_result, _error, contractId) => [{ type: 'Message', id: contractId }],
    }),
    // Chat step 2: send one message. On success your own chat and Messages page fetch again
    // (even if the doorbell is offline). A 409 means the contract just closed, so the
    // contract refetches.
    sendMessage: build.mutation<Message, { contractId: string; text: string }>({
      query: (data) => ({ url: '/messages', method: 'POST', data }),
      transformResponse: (response: { message: Message }) => response.message,
      invalidatesTags: (_result, error, { contractId }) =>
        error
          ? [{ type: 'Contract', id: contractId }]
          : [{ type: 'Message', id: contractId }, 'Conversation'],
    }),
    // The Messages page: your chats, the most recent first. A ring (AppLayout), sending or
    // reading invalidates 'Conversation', so the order and the unread counts fetch again.
    getConversations: build.query<Conversation[], void>({
      query: () => ({ url: '/messages/conversations' }),
      transformResponse: (response: { conversations: Conversation[] }) => response.conversations,
      providesTags: ['Conversation'],
    }),
    // ChatPanel calls it when the chat shows unread messages from the other person.
    // Returns how many messages became read.
    markMessagesRead: build.mutation<number, string>({
      query: (contractId) => ({ url: '/messages/read', method: 'POST', data: { contractId } }),
      transformResponse: (response: { count: number }) => response.count,
      invalidatesTags: ['Conversation'],
    }),
  }),
});

export const {
  useGetMessagesQuery,
  useSendMessageMutation,
  useGetConversationsQuery,
  useMarkMessagesReadMutation,
} = messagesApi;
