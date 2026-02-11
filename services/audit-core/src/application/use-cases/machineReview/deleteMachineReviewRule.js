export async function deleteMachineReviewRule({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || 0)
  if (!tenantId) return { status: 400, error: 'tenantId is required' }
  const ruleId = String(req?.params?.ruleId || '').trim()
  if (!ruleId) return { status: 400, error: 'ruleId is required' }

  const existing = await deps.machineReviewRuleDraftRepo.findById({ tenantId, id: ruleId })
  if (!existing) return { status: 404, error: 'rule draft not found' }

  const status = String(existing.status || '').toUpperCase()
  const usageCount = deps?.machineReviewFindingRepo?.countByRuleId
    ? await deps.machineReviewFindingRepo.countByRuleId({ tenantId, ruleId })
    : 0

  if (['ACTIVE', 'READY'].includes(status) && usageCount > 0) {
    return { status: 409, error: 'enabled rule already used by machine review cannot be deleted' }
  }

  if (status !== 'DRAFT') {
    return { status: 409, error: 'only DRAFT rules can be deleted' }
  }

  await deps.machineReviewRuleDraftRepo.deleteById({ tenantId, id: ruleId })
  return { ok: true }
}

export default deleteMachineReviewRule
