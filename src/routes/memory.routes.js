const express = require('express');
const controller = require('../controllers/memory.controller');
const {
  validateTranscript,
  validateCreateMemory,
  validateListQuery,
  validateSearchQuery,
  validateMemoryId,
} = require('../middleware/validate');

const authenticate = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.post('/transcript', validateTranscript, controller.importTranscript);
router.post('/', validateCreateMemory, controller.createMemory);
router.get('/', validateListQuery, controller.listMemories);
router.get('/search', validateSearchQuery, controller.searchMemories);
router.delete('/:id', validateMemoryId, controller.deleteMemory);

module.exports = router;
