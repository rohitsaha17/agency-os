import { prisma } from "@/lib/prisma";

/**
 * The internal-portal deployment (Gloo) serves one company. Unauthenticated
 * requests such as "request access" need to know which workspace's admins to
 * tell. PORTAL_ORG_ID pins it; without it, a database holding exactly one
 * workspace is unambiguous. Anything else returns null and the caller only
 * records the request.
 */
export async function resolvePortalOrgId(): Promise<string | null> {
  const pinned = process.env.PORTAL_ORG_ID?.trim();
  if (pinned) {
    const org = await prisma.organization.findUnique({ where: { id: pinned }, select: { id: true } });
    return org?.id ?? null;
  }
  const orgs = await prisma.organization.findMany({ select: { id: true }, take: 2 });
  return orgs.length === 1 ? orgs[0].id : null;
}

/** Active owners and admins of a workspace — the people who manage accounts. */
export async function workspaceAdmins(organizationId: string) {
  return prisma.user.findMany({
    where: { organizationId, isActive: true, role: { in: ["OWNER", "ADMIN"] } },
    select: { id: true, name: true, email: true },
  });
}
