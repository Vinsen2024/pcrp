export async function submitMachineReviewFeedback({ prisma, req }) {
  const findingId = Number(req.params.id);
  const userId = req.user.id;
  const { status, note } = req.body || {};

  if (!status || !["CONFIRMED", "FALSE_POSITIVE"].includes(String(status))) {
    return { status: 400, error: "invalid status" };
  }

  const finding = await prisma.machineReviewFinding.findUnique({ where: { id: findingId } });
  if (!finding) return { status: 404, error: "finding not found" };

  const feedback = await prisma.machineReviewFeedback.create({
    data: {
      findingId,
      reviewer: userId,
      status: String(status),
      note: note ? String(note) : null,
    },
  });

  return { ok: true, feedback };
}
