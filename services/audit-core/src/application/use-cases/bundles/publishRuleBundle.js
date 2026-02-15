import { buildRuleBundlePayload } from './buildRuleBundlePayload.js';

function buildImpactDigestText({ version, fingerprint, impactReport, previewOnly = false }) {
  const summary = impactReport?.summary || {};
  const impacted = Array.isArray(impactReport?.rulesImpacted) ? impactReport.rulesImpacted : [];
  const grouped = impacted.reduce((acc, item) => {
    const key = item?.impactType || 'UNKNOWN';
    acc[key] = acc[key] || [];
    acc[key].push(String(item?.ruleId || 'unknown'));
    return acc;
  }, {});
  const parts = Object.entries(grouped).map(([type, ids]) => {
    const top = ids.slice(0, 5);
    const more = ids.length > 5 ? ` +${ids.length - 5} more` : '';
    return `${type}: ${top.join(', ')}${more}`;
  });
  return [
    previewOnly ? `bundle preview ${fingerprint}` : `bundle v${version} ${fingerprint}`,
    `changedElements=${summary.changedElementCount || 0}, changedRules=${summary.changedRuleCount || 0}, impactedRules=${summary.impactedRuleCount || 0}`,
    `rulesImpacted=${parts.join(' | ') || 'none'}`,
  ].join('\n');
}

export async function publishRuleBundle({ deps, req }) {
  const tenantId = Number(req?.user?.tenantId || req?.body?.tenantId || 0);
  if (!tenantId) return { status: 400, error: 'tenantId is required' };

  const includeImpact = String(req?.query?.includeImpact || req?.body?.includeImpact || '0') === '1' || req?.body?.includeImpact === true;
  const previewOnly = String(req?.query?.preview || req?.body?.preview || '0') === '1' || req?.body?.preview === true;
  const allowNoOp = req?.body?.allowNoOp !== false;
  const { payload, fingerprint, counts, publishReport, impactReport } = await buildRuleBundlePayload({ deps, tenantId });
  if (Array.isArray(publishReport?.validation?.missingRefs) && publishReport.validation.missingRefs.length > 0) {
    return {
      status: 400,
      error: 'publish validation failed: missing referenced elements',
      publishReport,
      impactReport: includeImpact ? impactReport : { summary: impactReport.summary, noOp: impactReport.noOp },
    };
  }
  if (impactReport?.noOp && !allowNoOp) {
    return {
      status: 409,
      error: 'publish blocked: no-op detected, allowNoOp=false',
      publishReport: {
        ...publishReport,
        flags: { noOp: true },
        reason: 'No diff detected between current active bundle and new bundle payload.',
      },
      impactReport: includeImpact ? impactReport : { summary: impactReport.summary, noOp: true },
    };
  }

  const impactDigestText = buildImpactDigestText({
    version: null,
    fingerprint,
    impactReport,
    previewOnly,
  });

  if (previewOnly) {
    return {
      ok: true,
      preview: true,
      fingerprint,
      counts,
      publishReport: {
        ...publishReport,
        flags: { noOp: Boolean(impactReport?.noOp) },
        reason: impactReport?.noOp ? 'no-op preview: runtime result not expected to change' : 'preview generated with effective diffs',
      },
      impactReport: includeImpact ? impactReport : { summary: impactReport.summary, noOp: impactReport.noOp },
      impactDigestText,
    };
  }

  const created = await deps.ruleBundleRepo.publish({
    tenantId,
    actorId: req?.user?.id || null,
    note: req?.body?.note ? String(req.body.note) : null,
    fingerprint,
    payloadJson: payload,
  });

  const publishImpactDigestText = buildImpactDigestText({
    version: created.version,
    fingerprint,
    impactReport,
    previewOnly: false,
  });

  return {
    ok: true,
    bundleId: created.id,
    version: created.version,
    fingerprint,
    counts,
    publishedAt: created.publishedAt,
    publishReport: {
      ...publishReport,
      flags: { noOp: Boolean(impactReport?.noOp) },
      reason: impactReport?.noOp ? 'no-op publish: runtime result not expected to change' : 'bundle published with effective diffs',
    },
    impactReport: includeImpact ? impactReport : { summary: impactReport.summary, noOp: impactReport.noOp },
    impactDigestText: publishImpactDigestText,
  };
}

export default publishRuleBundle;
