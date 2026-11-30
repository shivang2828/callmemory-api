const { AppError } = require('../middleware/errorHandler');

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

// Keep complete first-person statements so qualifiers such as "no longer" survive.
const factStart = /^(?:I(?:['’]m| am| (?:prefer|like|love|hate|need|have|work|live|speak|use|avoid|can|cannot|don['’]t|do not|no longer))\b|My (?:name|preferred|daughter|son|wife|husband|partner|allergies|address|schedule|availability|language)\b)/i;

function extractFacts(transcript) {
  const facts = new Set();
  let caller = true;
  for (const line of transcript.split(/\r?\n/)) {
    const turn = /^\s*([a-z][a-z -]{0,30}):\s*(.*)$/i.exec(line);
    if (turn) caller = /^(caller|customer|user|client)$/i.test(turn[1].trim());
    if (!caller) continue;
    const speech = turn ? turn[2] : line;
    for (const { segment } of sentences.segment(speech)) {
      const text = segment.trim();
      if (text.includes('?') || !factStart.test(text)) continue;
      if (text.length > 2000) throw new AppError(400, 'An extracted fact exceeds 2000 characters');
      facts.add(text);
    }
  }
  return [...facts];
}

module.exports = { extractFacts };
