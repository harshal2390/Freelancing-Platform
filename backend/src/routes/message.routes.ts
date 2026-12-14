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
// contract is theirs (else 404). An admin may only read a DISPUTED contract's chat (D-021).
const parties = requireRole('EMPLOYER', 'FREELANCER');

router.use(requireAuth);

router.get(
  '/',
  requireRole('EMPLOYER', 'FREELANCER', 'ADMIN'),
  validateQuery(contractChatSchema),
  showMessages,
);
router.post('/', parties, validateBody(sendMessageSchema), postMessage);
router.get('/conversations', parties, showConversations);
router.post('/read', parties, validateBody(contractChatSchema), postMessagesRead);

export default router;
