import bcrypt from "bcryptjs";
import { signToken } from "../../../entrypoints/http/middleware/auth.js";

export async function login({ deps, req }) {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return { status: 400, body: { code: 400, message: "username/password required" } };
  }

  const user = await deps.userRepo.findUnique({
    where: { username },
    include: { tenant: true },
  });
  if (!user) return { status: 401, body: { code: 401, message: "Invalid credentials" } };
  if (user.isActive === false) return { status: 403, body: { code: 403, message: "User disabled" } };

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return { status: 401, body: { code: 401, message: "Invalid credentials" } };

  const token = signToken(user);
  return {
    status: 200,
    body: {
      token,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName || null,
        role: user.role,
        isActive: user.isActive,
        tenantId: user.tenantId,
        tenantCode: user.tenant?.code || null,
      },
    },
  };
}
