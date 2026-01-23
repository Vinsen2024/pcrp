import bcrypt from "bcryptjs";

export async function updatePassword({ deps, req }) {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword) {
    return { status: 400, body: { code: 400, message: "oldPassword/newPassword required" } };
  }

  const user = await deps.userRepo.findUnique({ where: { id: req.user.id } });
  if (!user) return { status: 404, body: { code: 404, message: "user not found" } };
  const ok = await bcrypt.compare(oldPassword, user.passwordHash);
  if (!ok) return { status: 400, body: { code: 400, message: "invalid password" } };

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await deps.userRepo.update({
    where: { id: user.id },
    data: { passwordHash },
  });
  return { status: 200, body: { ok: true } };
}
