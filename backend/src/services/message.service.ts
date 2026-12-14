import type { ContractStatus, Message } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { emitToUsers } from '../lib/socket';
import { ApiError } from '../utils/ApiError';
import type { ContractChatQuery, SendMessageInput } from '../validators/message.validator';
import type { AuthUser } from './auth.service';
import { contractView, type ContractView } from './contract.service';

/** One row of the Messages page: the contract, its last message and your unread count. */
export type Conversation = ContractView & { lastMessage: Message | null; unreadCount: number };

/** After these, the chat is read-only (spec §3.10). */
const CLOSED_STATUSES: ContractStatus[] = ['COMPLETED', 'CANCELLED'];

/**
 * The contract behind a chat, only for its employer and its freelancer.
 * Anyone else gets 404, so we don't reveal that the contract exists.
 */
async function findChatContract(contractId: string, userId: string) {
  const contract = await prisma.contract.findUnique({
    where: { id: contractId },
    select: { id: true, employerId: true, freelancerId: true, status: true },
  });
  if (!contract || (contract.employerId !== userId && contract.freelancerId !== userId)) {
    throw new ApiError(404, 'Contract not found');
  }
  return contract;
}

/**
 * One contract's chat, oldest first. Every message: a contract's chat is small (D-019).
 * An admin may read it only while the contract is DISPUTED, to decide (spec §3.10, D-021).
 */
export async function listContractMessages(contractId: string, user: AuthUser): Promise<Message[]> {
  if (user.role === 'ADMIN') {
    const contract = await prisma.contract.findUnique({
      where: { id: contractId },
      select: { status: true },
    });
    if (contract?.status !== 'DISPUTED') throw new ApiError(404, 'Contract not found');
  } else {
    await findChatContract(contractId, user.id);
  }
  return prisma.message.findMany({ where: { contractId }, orderBy: { createdAt: 'asc' } });
}

/**
 * Saves a message, then rings the doorbell for both people on the contract (D-019).
 * The ring carries only the contract id: each browser then reloads the chat with
 * GET /api/messages, which checks access again. So the socket never shows anyone a
 * message they aren't allowed to read.
 */
export async function sendMessage(
  userId: string,
  { contractId, text }: SendMessageInput,
): Promise<Message> {
  const contract = await findChatContract(contractId, userId);
  // A check, then the write (like jobs, D-013): a message that slips in while the contract
  // is closing is harmless, unlike money.
  if (CLOSED_STATUSES.includes(contract.status)) {
    throw new ApiError(409, 'This contract is closed, so its chat is read-only');
  }

  const message = await prisma.message.create({ data: { contractId, senderId: userId, text } });
  emitToUsers([contract.employerId, contract.freelancerId], 'message:new', { contractId });
  return message;
}

/**
 * The Messages page (spec §3.10): every contract you're on, the most recent chat first.
 * A chat without messages counts from the hire. Unread = the other person's messages that
 * you haven't opened yet (read_at empty). Prisma loads the chats' messages to pick the last
 * one, which is fine while chats are small (D-019).
 */
export async function listConversations(userId: string): Promise<Conversation[]> {
  const contracts = await prisma.contract.findMany({
    where: { OR: [{ employerId: userId }, { freelancerId: userId }] },
    omit: contractView.omit,
    include: {
      ...contractView.include,
      messages: { orderBy: { createdAt: 'desc' }, take: 1 }, // the last message
      _count: { select: { messages: { where: { senderId: { not: userId }, readAt: null } } } },
    },
  });

  const conversations = contracts.map(({ messages, _count, ...contract }) => ({
    ...contract,
    lastMessage: messages[0] ?? null,
    unreadCount: _count.messages,
  }));
  const lastActivity = ({ lastMessage, createdAt }: Conversation) =>
    (lastMessage?.createdAt ?? createdAt).getTime();
  return conversations.sort((a, b) => lastActivity(b) - lastActivity(a));
}

/**
 * Opening a chat marks the other person's messages as read (spec §3.10); your own stay as
 * they are. Allowed on closed contracts too, because reading never closes. No ring: nobody
 * else needs to know (no "Seen" ticks). Returns how many messages it marked.
 */
export async function markMessagesRead(
  userId: string,
  { contractId }: ContractChatQuery,
): Promise<number> {
  await findChatContract(contractId, userId);
  const { count } = await prisma.message.updateMany({
    where: { contractId, senderId: { not: userId }, readAt: null },
    data: { readAt: new Date() },
  });
  return count;
}
