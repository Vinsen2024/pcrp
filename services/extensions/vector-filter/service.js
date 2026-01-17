import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const seedsPath = path.join(__dirname, "seeds.json");

const tokenize = (text) => {
  const rawTokens = String(text)
    .toLowerCase()
    .match(/[a-z0-9\u4e00-\u9fa5]+/g);
  if (!rawTokens) return [];
  const tokens = [];
  for (const token of rawTokens) {
    if (/^[\u4e00-\u9fa5]+$/.test(token) && token.length > 1) {
      tokens.push(...token.split(""));
    } else {
      tokens.push(token);
    }
  }
  return tokens;
};

const vectorize = (text) => {
  const tokens = tokenize(text);
  const vector = new Map();
  for (const token of tokens) {
    vector.set(token, (vector.get(token) || 0) + 1);
  }
  return vector;
};

const centroid = (seedTexts) => {
  const aggregate = new Map();
  for (const seedText of seedTexts) {
    const vector = vectorize(seedText);
    for (const [term, value] of vector.entries()) {
      aggregate.set(term, (aggregate.get(term) || 0) + value);
    }
  }
  const count = Math.max(seedTexts.length, 1);
  for (const [term, value] of aggregate.entries()) {
    aggregate.set(term, value / count);
  }
  return aggregate;
};

const cosineSimilarity = (vectorA, vectorB) => {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const value of vectorA.values()) {
    normA += value * value;
  }
  for (const value of vectorB.values()) {
    normB += value * value;
  }

  for (const [term, value] of vectorA.entries()) {
    const other = vectorB.get(term);
    if (other) {
      dot += value * other;
    }
  }

  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

const loadSeeds = () => {
  const raw = fs.readFileSync(seedsPath, "utf8");
  const data = JSON.parse(raw);
  return Array.isArray(data) ? data : [];
};

const summarizeEvidence = (textVector, seedVector, topic, score, threshold) => {
  const sharedTerms = [];
  const sortedSeedTerms = [...seedVector.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([term]) => term);
  for (const term of sortedSeedTerms) {
    if (textVector.has(term)) {
      sharedTerms.push(term);
    }
    if (sharedTerms.length >= 5) break;
  }

  const sharedSummary = sharedTerms.length ? `Shared terms: ${sharedTerms.join(", ")}.` : "No obvious shared terms.";
  return `Topic ${topic} score ${score.toFixed(3)} (threshold ${threshold}). ${sharedSummary}`;
};

export const evaluateVectorFilter = ({ text, topic }) => {
  const seeds = loadSeeds();
  const filteredSeeds = topic
    ? seeds.filter((seed) => String(seed.topic).toUpperCase() === String(topic).toUpperCase())
    : seeds;

  if (!filteredSeeds.length) {
    return {
      risk_score: 0,
      hit_topic: null,
      evidence: "No seed topics configured for the requested filter.",
    };
  }

  const textVector = vectorize(text);
  if (!textVector.size) {
    return {
      risk_score: 0,
      hit_topic: null,
      evidence: "No valid tokens found in input text.",
    };
  }

  let best = null;
  for (const seed of filteredSeeds) {
    const seedVector = centroid(seed.seed_texts || []);
    const score = cosineSimilarity(textVector, seedVector);
    if (!best || score > best.score) {
      best = {
        topic: seed.topic,
        threshold: Number(seed.threshold ?? 0),
        score,
        seedVector,
      };
    }
  }

  if (!best) {
    return {
      risk_score: 0,
      hit_topic: null,
      evidence: "No matching seed topics found.",
    };
  }

  const hit = best.score >= best.threshold ? best.topic : null;
  return {
    risk_score: Number(best.score.toFixed(4)),
    hit_topic: hit,
    evidence: summarizeEvidence(textVector, best.seedVector, best.topic, best.score, best.threshold),
  };
};
