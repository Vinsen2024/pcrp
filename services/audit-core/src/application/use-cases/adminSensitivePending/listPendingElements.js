export async function listPendingElements({ deps, tenantId, status }) {
  if (!tenantId) {
    const error = new Error("tenantId is required");
    error.status = 400;
    throw error;
  }
  return deps.sensitivePendingRepo.listPending({ tenantId, status });
}

export default listPendingElements;
