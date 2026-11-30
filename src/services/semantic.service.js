const winkNLP = require('wink-nlp');
const { cosine } = require('wink-nlp/utilities/similarity.js').vector;

// Below this cosine similarity a memory is not considered related to the query.
const MIN_SCORE = 0.45;

let nlp;

// Loading the word vectors takes a few seconds, so server.js calls this once
// at startup instead of making the first request wait.
function loadModel() {
  nlp ??= winkNLP(require('wink-eng-lite-web-model'), ['sbd'], require('wink-embeddings-sg-100d'));
  return nlp;
}

// Averages the vectors of the meaningful words in the text.
// Returns 101 numbers: 100 dimensions plus the vector's length, which
// wink's cosine() uses to avoid recomputing it.
function embed(text) {
  const model = loadModel();
  return model.readDoc(text).tokens()
    .filter((token) => token.out(model.its.type) === 'word' && !token.out(model.its.stopWordFlag))
    .out(model.its.value, model.as.vector);
}

// Tags are part of what a memory is about, so they go into its vector too.
function embedMemory({ text, tags = [] }) {
  return embed([text, ...tags].join(' '));
}

// Scores one user's memories against the query and keeps the best `limit`.
// Memories saved before v3 have no stored vector: compute it now and return it
// in `backfill`, so the caller can save it and never compute it again.
async function rankMemories(cursor, query, limit) {
  const queryVector = embed(query);
  const best = [];
  const backfill = [];

  for await (const memory of cursor) {
    let vector = memory.embedding;
    if (!vector?.length) {
      vector = embedMemory(memory);
      backfill.push({ id: memory._id, embedding: vector });
    }

    const score = cosine(queryVector, vector);
    // Text with no known words gives a zero vector and a NaN score, which fails this check.
    if (score >= MIN_SCORE) {
      best.push({ ...memory, score });
      best.sort((a, b) => b.score - a.score);
      if (best.length > limit) best.pop();
    }
  }

  return { best, backfill };
}

module.exports = { loadModel, embedMemory, rankMemories };
