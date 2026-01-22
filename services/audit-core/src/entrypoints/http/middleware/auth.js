import jwt from "jsonwebtoken";
import { prisma } from "../../../server/src/services/prisma.js";

/**
 * JWT auth middleware.
 * - Expected header: Authorization: Bearer <token>
 * - On success: req.user = { sub, username, role }
 */
export async function authMiddleware(req, res, next) {
  const auth = req.header("authorization") || "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return res.status(401).json({ code: 401, message: "Unauthorized" });

  const secret = process.env.JWT_SECRET;
  if (!secret) return res.status(500).json({ code: 500, message: "Server missing JWT_SECRET" });

  try {
    const payload = jwt.verify(m[1], secret);
    const dbUser = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { tenant: true },
    });
    if (!dbUser || dbUser.isActive === false) return res.status(403).json({ code: 403, message: "User disabled" });
    req.user = {
      id: dbUser.id,
      sub: dbUser.id,
      username: dbUser.username,
      displayName: dbUser.displayName || null,
      role: dbUser.role,
      isActive: dbUser.isActive,
      tenantId: dbUser.tenantId,
      tenantCode: dbUser.tenant?.code || null,
    };
    next();
  } catch (_e) {
    return res.status(401).json({ code: 401, message: "Unauthorized" });
  }
}

export function requireRole(role) {
  return (req, res, next) => {
    const user = req.user;
    if (!user) return res.status(401).json({ code: 401, message: "Unauthorized" });
    if (user.role !== role) return res.status(403).json({ code: 403, message: "Forbidden" });
    next();
  };
}

export function requireRoleAny(roles) {
  return (req, res, next) => {
    const user = req.user;
    if (!user) return res.status(401).json({ code: 401, message: "Unauthorized" });
    if (!Array.isArray(roles) || roles.length === 0) {
      return res.status(500).json({ code: 500, message: "Server misconfigured roles" });
    }
    if (!roles.includes(user.role)) return res.status(403).json({ code: 403, message: "Forbidden" });
    return next();
  };
}

export function requireOpsOrTenantAdmin(req, res, next) {
  const user = req.user;
  if (!user) return res.status(401).json({ code: 401, message: "Unauthorized" });
  if (["ADMIN", "OPS", "TENANT_ADMIN"].includes(user.role)) {
    return next();
  }
  return res.status(403).json({ code: 403, message: "Forbidden" });
}

export function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Missing JWT_SECRET");
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
      tenantId: user.tenantId,
      tenantCode: user.tenant?.code || user.tenantCode || null,
    },
    secret,
    { expiresIn: "7d" }
  );
}
