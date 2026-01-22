export async function deleteSensitiveTerm({ deps, req }) {
  const id = Number(req.params.id);
  const item = await deps.sensitiveTermRepo.findUniqueById({ id });
  if (!item) return { status: 404, error: "term not found" };

  await deps.sensitiveTermRepo.deleteById({ id });
  return { ok: true };
}
