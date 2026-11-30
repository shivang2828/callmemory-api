const winkNLP = require('wink-nlp');
const { cosine } = require('wink-nlp/utilities/similarity.js').vector;

let nlp;

function embed(text) {
  // Load the large vocabulary only when someone first uses semantic search.
  nlp ??= winkNLP(require('wink-eng-lite-web-model'), ['sbd'], require('wink-embeddings-sg-100d'));
  return nlp.readDoc(text).tokens()
    .filter(token => token.out(nlp.its.type) === 'word' && !token.out(nlp.its.stopWordFlag))
    .out(nlp.its.value, nlp.as.vector);
}

async function rankMemories(cursor, query, limit) {
  const queryVector = embed(query);
  const best = [];
  for await (const memory of cursor) {
    const score = cosine(queryVector, embed([memory.text, ...memory.tags].join(' ')));
    // Empty or unknown words can yield NaN. Only keep meaningful positive matches.
    if (score >= 0.45) {
      best.push({ ...memory, score });
      best.sort((a, b) => b.score - a.score);
      if (best.length > limit) best.pop();
    }
  }
  return best;
}

module.exports = { rankMemories };
