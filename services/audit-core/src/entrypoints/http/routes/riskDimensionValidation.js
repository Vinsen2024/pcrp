export const DIMENSION_OPTIONS = [
  "领导人",
  "主权",
  "政治",
  "历史",
  "宗教",
  "暴恐",
  "色情",
  "低俗",
  "性别",
];

export const REASON_CODE_OPTIONS = {
  领导人: ["提及", "评价", "影射"],
  主权: ["独立分裂", "领土归属", "地图边界", "主权叙事"],
  政治: ["政体制度", "意识形态", "政治立场", "政治组织"],
  历史: ["重大事件", "叙事方式", "因果关系", "评价定性"],
  宗教: ["信仰内容", "宗教组织", "政治化", "极端化"],
  暴恐: ["暴力行为", "恐怖组织", "煽动美化", "实操方法"],
  色情: ["性行为描写", "性暗示", "未成年人", "图片影像"],
  低俗: ["粗俗语言", "反社会价值", "自残自杀", "毒品成瘾"],
  性别: ["性别认同", "性少数议题", "相关运动", "价值主张"],
};

export function validateDimensionReason(dimension, reasonCode) {
  const normalizedDimension = String(dimension || "").trim();
  if (!normalizedDimension || !DIMENSION_OPTIONS.includes(normalizedDimension)) {
    return {
      ok: false,
      message: `dimension must be one of: ${DIMENSION_OPTIONS.join(" / ")}`,
    };
  }
  const normalizedReason = reasonCode == null ? "" : String(reasonCode).trim();
  if (!normalizedReason) {
    return { ok: true, dimension: normalizedDimension, reasonCode: null };
  }
  if (normalizedReason === "通用") {
    return { ok: true, dimension: normalizedDimension, reasonCode: "通用" };
  }
  const allowed = REASON_CODE_OPTIONS[normalizedDimension] || [];
  if (!allowed.includes(normalizedReason)) {
    return {
      ok: false,
      message: `reasonCode must be one of: ${["通用", ...allowed].join(" / ")}`,
    };
  }
  return { ok: true, dimension: normalizedDimension, reasonCode: normalizedReason };
}
