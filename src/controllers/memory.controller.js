const memoryService = require('../services/memory.service');

// Controllers only translate HTTP <-> service calls. Validation already ran in
// middleware, and any thrown error goes to the central error handler.

async function createMemory(req, res) {
  const memory = await memoryService.createMemory(req.validated);
  res.status(201).json({ memory });
}

async function listMemories(req, res) {
  const memories = await memoryService.listMemories(req.validated);
  res.json({ count: memories.length, memories });
}

async function searchMemories(req, res) {
  const { memories, cacheHit } = await memoryService.searchMemories(req.validated);
  // Lets you see the cache working from curl without changing the body.
  res.set('X-Cache', cacheHit ? 'HIT' : 'MISS');
  res.json({ count: memories.length, memories });
}

async function importTranscript(req, res) {
  const memories = await memoryService.importTranscript(req.validated);
  res.json({ count: memories.length, memories });
}

async function deleteMemory(req, res) {
  await memoryService.deleteMemory(req.validated);
  // 204 No Content: it worked, and there is nothing to send back.
  res.status(204).end();
}

module.exports = { importTranscript, createMemory, listMemories, searchMemories, deleteMemory };
