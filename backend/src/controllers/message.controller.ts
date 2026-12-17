import type { Request, Response } from 'express';
import {
  listContractMessages,
  listConversations,
  markMessagesRead,
  sendMessage,
} from '../services/message.service';

// Query strings are checked by validateQuery (res.locals.query), bodies by validateBody.

/** GET /api/messages?contractId= (its employer or freelancer, or an admin while DISPUTED) */
export async function showMessages(req: Request, res: Response): Promise<void> {
  res.json({ messages: await listContractMessages(res.locals.query.contractId, req.user!) });
}

/** POST /api/messages (its employer or freelancer: send a message; the doorbell rings) */
export async function postMessage(req: Request, res: Response): Promise<void> {
  res.status(201).json({ message: await sendMessage(req.user!.id, req.body) });
}

/** GET /api/messages/conversations (the Messages page: your chats, most recent first) */
export async function showConversations(req: Request, res: Response): Promise<void> {
  res.json({ conversations: await listConversations(req.user!.id) });
}

/** POST /api/messages/read (opening a chat: the other person's messages become read) */
export async function postMessagesRead(req: Request, res: Response): Promise<void> {
  res.json({ count: await markMessagesRead(req.user!.id, req.body) });
}
