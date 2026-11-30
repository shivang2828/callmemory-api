const express = require('express');
const controller = require('../controllers/memory.controller');
const {
  validateCreateMemory,
  validateListQuery,
  validateSearchQuery,
} = require('../middleware/validate');

const router = express.Router();

router.post('/', validateCreateMemory, controller.createMemory);
router.get('/', validateListQuery, controller.listMemories);
router.get('/search', validateSearchQuery, controller.searchMemories);

module.exports = router;
