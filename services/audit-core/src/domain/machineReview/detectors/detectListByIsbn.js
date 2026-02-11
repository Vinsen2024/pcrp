const MATCH_TYPE = "ISBN";

function normalizeIsbn(isbn) {
  if (isbn == null) return "";
  return String(isbn).trim();
}

function normalizeListType(value) {
  const raw = String(value || "").trim().toUpperCase();
  if (raw === "WHITE" || raw === "BLACK") return raw;
  return null;
}

function buildGroupIndex(groups) {
  const index = new Map();
  (Array.isArray(groups) ? groups : []).forEach((group) => {
    const listType = normalizeListType(group?.listType);
    if (!listType) return;
    const enabled = group?.enabled !== false;
    if (!enabled) return;
    index.set(Number(group.id), {
      groupId: Number(group.id),
      groupName: String(group.groupName || group.name || ""),
      listType,
    });
  });
  return index;
}

function buildSafeGroupIndex(groups, items) {
  const groupIndex = buildGroupIndex(groups);
  const itemList = Array.isArray(items) ? items : [];
  const isbnTypes = new Map();

  itemList.forEach((item) => {
    if (item?.enabled === false) return;
    const matchType = String(item?.matchType || MATCH_TYPE).trim().toUpperCase();
    if (matchType !== MATCH_TYPE) return;
    const isbn = normalizeIsbn(item?.matchValue);
    if (!isbn) return;
    const group = groupIndex.get(Number(item.groupId));
    if (!group) return;
    if (!isbnTypes.has(isbn)) isbnTypes.set(isbn, new Set());
    isbnTypes.get(isbn).add(group.listType);
  });

  isbnTypes.forEach((types, isbn) => {
    if (types.has("BLACK") && types.has("WHITE")) {
      console.error("[detectListByIsbn] list conflict detected in snapshot, skipping isbn", {
        matchKey: isbn,
        listTypes: Array.from(types),
      });
    }
  });

  return { groupIndex, isbnTypes };
}

function collectMatches({ isbn, lists }) {
  const items = Array.isArray(lists?.items) ? lists.items : [];
  const { groupIndex, isbnTypes } = buildSafeGroupIndex(lists?.groups, items);
  const detectedTypes = isbnTypes.get(isbn);
  if (detectedTypes && detectedTypes.has("BLACK") && detectedTypes.has("WHITE")) {
    return [];
  }
  const matches = [];
  items.forEach((item) => {
    if (item?.enabled === false) return;
    const matchType = String(item?.matchType || MATCH_TYPE).trim().toUpperCase();
    if (matchType !== MATCH_TYPE) return;
    if (normalizeIsbn(item?.matchValue) !== isbn) return;
    const group = groupIndex.get(Number(item.groupId));
    if (!group) return;
    matches.push({
      groupId: group.groupId,
      groupName: group.groupName,
      listType: group.listType,
      itemId: Number(item.id),
      reason: item?.reason == null ? null : String(item.reason),
    });
  });
  return matches;
}

function summarizeGroups(matches, listType) {
  return matches.filter((match) => match.listType === listType);
}

export function detectListByIsbn(isbn, listsSnapshot) {
  const normalizedIsbn = normalizeIsbn(isbn);
  if (!normalizedIsbn) return null;
  const matches = collectMatches({ isbn: normalizedIsbn, lists: listsSnapshot });
  if (matches.length === 0) return null;

  const whiteMatches = summarizeGroups(matches, "WHITE");
  if (whiteMatches.length > 0) {
    return {
      matched: true,
      listType: "WHITE",
      groups: whiteMatches,
      field: "isbn",
      isbn: normalizedIsbn,
    };
  }

  const blackMatches = summarizeGroups(matches, "BLACK");
  if (blackMatches.length === 0) return null;
  return {
    matched: true,
    listType: "BLACK",
    groups: blackMatches,
    field: "isbn",
    isbn: normalizedIsbn,
  };
}

export default detectListByIsbn;
