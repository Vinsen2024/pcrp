export async function deleteMachineReviewRule({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0)
  if (!tenantId) return { status: 400, error: 'tenantId is required' }
  const ruleId = String(req?.params?.ruleId || '').trim()
  if (!ruleId) return { status: 400, error: 'ruleId is required' }

  const existing = await deps.machineReviewRuleDraftRepo.findById({ tenantId, id: ruleId })
  if (!existing) return { status: 404, error: 'rule draft not found' }

  const status = String(existing.status || '').toUpperCase()
  const inActiveRuleset = Boolean(existing.lastPublishedAt)
  const usageCount = deps?.machineReviewFindingRepo?.countByRuleId
    ? await deps.machineReviewFindingRepo.countByRuleId({ tenantId, ruleId })
    : 0

  if (inActiveRuleset || usageCount > 0 || !['DRAFT', 'READY'].includes(status)) {
    return { status: 409, error: 'rule cannot be deleted once published or used by machine review; disable it instead' }
  }

  await deps.machineReviewRuleDraftRepo.deleteById({ tenantId, id: ruleId })
  return { ok: true }
}

export default deleteMachineReviewRule
