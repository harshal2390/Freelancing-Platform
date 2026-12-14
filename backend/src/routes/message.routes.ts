import { Router } from 'express';
import {
  postMessage,
  postMessagesRead,
  showConversations,
  showMessages,
} from '../controllers/message.controller';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import { validateBody, validateQuery } from '../middlewares/validate.middleware';
import { contractChatSchema, sendMessageSchema } from '../validators/message.validator';

const router = Router();

// Chat is only between a contract's employer and its freelancer: the service checks that the
// contract is theirs (else 404). Admins read disputed chats later (Slice 8).
router.use(requireAuth, requireRole('EMPLOYER', 'FREELANCER'));

router.get('/', validateQuery(contractChatSchema), showMessages);
router.post('/', validateBody(sendMessageSchema), postMessage);
router.get('/conversations', showConversations);
router.post('/read', validateBody(contractChatSchema), postMessagesRead);

export default router;
