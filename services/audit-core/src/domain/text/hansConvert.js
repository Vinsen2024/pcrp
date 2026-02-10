import { createRequire } from "module";

const PHRASE_T2S_MAP = new Map([
  ["繁體", "繁体"],
  ["電腦", "电脑"],
  ["軟體", "软件"],
  ["檔案", "档案"],
  ["網路", "网络"],
  ["圖書", "图书"],
  ["關鍵詞", "关键词"],
]);

const CHAR_T2S_MAP = new Map([
  ["體", "体"], ["電", "电"], ["腦", "脑"], ["軟", "软"], ["檔", "档"],
  ["網", "网"], ["路", "路"], ["圖", "图"], ["書", "书"], ["關", "关"],
  ["鍵", "键"], ["詞", "词"], ["臺", "台"], ["萬", "万"], ["與", "与"],
  ["學", "学"], ["術", "术"], ["藥", "药"],
]);

const CACHE = new Map();
const MAX_CACHE_SIZE = 1024;
const MAX_CACHE_TEXT_LEN = 2048;

const require = createRequire(import.meta.url);
let externalConverter = null;
let lastMode = "fallback";

function toEngineLabel(mode) {
  return mode === "external" ? "opencc-js" : "fallback";
}

function buildExternalConverter() {
  // 优先使用成熟依赖（若运行环境已安装，例如 opencc-js）；
  // 若不可用，则自动回退到本地映射转换，确保扫描链路不崩。
  try {
    const mod = require("opencc-js");
    const candidate = mod?.default || mod;
    if (typeof candidate?.Converter === "function") {
      const converter = candidate.Converter({ from: "tw", to: "cn" });
      if (typeof converter === "function") return converter;
    }
    if (typeof candidate?.t2s === "function") return (text) => candidate.t2s(text);
    if (typeof candidate === "function") return (text) => candidate(text);
  } catch (_error) {
    // dependency unavailable in current env; fallback enabled
  }
  return null;
}

function resolveExternalConverter() {
  if (!externalConverter) externalConverter = buildExternalConverter();
  return externalConverter;
}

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
  for (const ch of input) out += CHAR_T2S_MAP.get(ch) || ch;
  return out;
}

function fallbackConvert(text) {
  return convertByChar(convertByPhrase(text));
}

export function hansToSimplified(input) {
  const text = String(input ?? "");
  if (!text) {
    lastMode = "fallback";
    return "";
  }

  if (text.length <= MAX_CACHE_TEXT_LEN) {
    const cached = CACHE.get(text);
    if (cached) return cached;
  }

  const converter = resolveExternalConverter();

  let result = "";
  if (converter) {
    try {
      result = String(converter(text));
      lastMode = "external";
    } catch (_error) {
      result = fallbackConvert(text);
      lastMode = "fallback";
    }
  } else {
    result = fallbackConvert(text);
    lastMode = "fallback";
  }

  if (text.length <= MAX_CACHE_TEXT_LEN) {
    setCache(text, result);
  }
  return result;
}

export function getHansEngineLabel() {
  return toEngineLabel(lastMode);
}

export function __getHansConverterMode() {
  return lastMode;
}

export function __setHansConverterForTest(converter) {
  externalConverter = typeof converter === "function" ? converter : null;
  CACHE.clear();
  lastMode = externalConverter ? "external" : "fallback";
}

export function __resetHansConverterForTest() {
  externalConverter = null;
  lastMode = "fallback";
  CACHE.clear();
}

export default {
  hansToSimplified,
  getHansEngineLabel,
  __getHansConverterMode,
  __setHansConverterForTest,
  __resetHansConverterForTest,
};
