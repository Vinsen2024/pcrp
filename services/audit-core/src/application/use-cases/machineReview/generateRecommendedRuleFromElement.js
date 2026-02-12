function actionByLevel(level) {
  const l = String(level || '').toUpperCase();
  if (l === 'HIGH') return 'BLOCK';
  if (l === 'MEDIUM') return 'REVIEW';
  return 'REVIEW';
}

export async function generateRecommendedRuleFromElement({ deps, tenantId, userId, term, coverageCount }) {
  if (!term?.dimension || !term?.level) {
    return { status: 400, error: '元素缺少 dimension/level，无法生成推荐规则' };
  }
  const phraseLike = String(term.term || '').includes(' ');
  const ruleId = `term:draft:recommend:${term.id}:${Date.now()}`;
  const payloadJson = {
    summary: `推荐规则:${term.term}`,
    matchMode: phraseLike ? 'PHRASE' : 'WORD',
    action: actionByLevel(term.level),
    elementId: `TERM:${term.id}`,
    dimension1: term.dimension,
    level: String(term.level || '').toUpperCase(),
    scope: ['title', 'author', 'publisher', 'bookSummary'],
  };

  const draft = await deps.machineReviewRuleDraftRepo.upsert({
    tenantId,
    id: ruleId,
    data: {
      ruleType: 'TERM',
      ruleTrack: 'ELEMENT_BASED',
      status: 'DRAFT',
      payloadJson,
      createdBy: userId || null,
      updatedBy: userId || null,
    },
  });

  return {
    ok: true,
    ruleId: draft.id,
    coverageCount,
    message: coverageCount > 0 ? '已被现有规则覆盖，仍已生成更精细草稿规则' : '已生成推荐规则草稿，去规则页查看',
  };
}

export default generateRecommendedRuleFromElement;
