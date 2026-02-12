-- Ensure only one active bundle per tenant under concurrent publish
CREATE UNIQUE INDEX IF NOT EXISTS "RuleBundle_single_active_per_tenant"
  ON "RuleBundle" ("tenantId")
  WHERE "isActive" = true;
