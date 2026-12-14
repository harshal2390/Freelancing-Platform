import { z } from 'zod';

/** Which contract's chat: GET /api/messages?contractId= and POST /api/messages/read. */
export const contractChatSchema = z.object({
  contractId: z.uuid({ error: 'contractId must be a valid id' }),
});

/** POST /api/messages: text only, 1-2000 characters (spec §3.10). Saved trimmed, so "   " is empty. */
export const sendMessageSchema = z.object({
  contractId: z.uuid({ error: 'contractId must be a valid id' }),
  text: z
    .string({ error: 'Write a message' })
    .trim()
    .min(1, { error: 'Write a message' })
    .max(2000, { error: 'A message can be at most 2000 characters' }),
});

export type ContractChatQuery = z.infer<typeof contractChatSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
