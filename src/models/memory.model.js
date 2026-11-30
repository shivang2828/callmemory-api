const mongoose = require('mongoose');

const memorySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    tags: { type: [String], default: [] },
    // Word-vector of text + tags, saved once so semantic search does not
    // recompute it on every query. select: false keeps it out of normal reads
    // (about 1 KB per memory); semantic search asks for it with +embedding.
    // default: undefined, so memories saved before v3 have no field at all.
    embedding: { type: [Number], select: false, default: undefined },
  },
  {
    // Adds createdAt and updatedAt automatically.
    timestamps: true,
  }
);

// Serves "latest memories for a user": filter by userId, sort by newest first.
memorySchema.index({ userId: 1, createdAt: -1 });

// Required for $text search. Matches on words in text and tags;
// a tag match counts more than a match in the text.
memorySchema.index(
  { text: 'text', tags: 'text' },
  { weights: { text: 1, tags: 3 }, name: 'memory_text_search' }
);

module.exports = mongoose.model('Memory', memorySchema);
