const PHRASE_T2S_MAP = new Map([
  ["繁體", "繁体"],
  ["電腦", "电脑"],
  ["軟體", "软件"],
  ["圖書", "图书"],
  ["關鍵詞", "关键词"],
]);

const CHAR_T2S_MAP = new Map([
  ["體", "体"],
  ["電", "电"],
  ["腦", "脑"],
  ["軟", "软"],
  ["圖", "图"],
  ["書", "书"],
  ["關", "关"],
  ["鍵", "键"],
  ["詞", "词"],
  ["臺", "台"],
  ["萬", "万"],
  ["與", "与"],
  ["學", "学"],
  ["術", "术"],
  ["藥", "药"],
]);

const CACHE = new Map();
const MAX_CACHE_SIZE = 1024;

function setCache(key, value) {
  if (CACHE.size >= MAX_CACHE_SIZE) {
    const first = CACHE.keys().next();
    if (!first.done) CACHE.delete(first.value);
  }
  CACHE.set(key, value);
}

function convertByPhrase(input) {
  let text = input;
  PHRASE_T2S_MAP.forEach((simplified, traditional) => {
    if (!text.includes(traditional)) return;
    text = text.split(traditional).join(simplified);
  });
  return text;
}

function convertByChar(input) {
  let out = "";
  for (const ch of input) {
    out += CHAR_T2S_MAP.get(ch) || ch;
  }
  return out;
}

export function hansToSimplified(input) {
  const text = String(input ?? "");
  if (!text) return "";
  const cached = CACHE.get(text);
  if (cached) return cached;

  const phraseConverted = convertByPhrase(text);
  const result = convertByChar(phraseConverted);
  setCache(text, result);
  return result;
}

export default {
  hansToSimplified,
};
