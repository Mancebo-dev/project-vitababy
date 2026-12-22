import { headers } from "next/headers";
import { prisma } from "../db/prisma";
import { auth } from "./auth";

export async function getAdminSessionOrNull() {
  const headersList = await headers();
  const session = await auth.api.getSession({ headers: headersList });
  if (!session?.user) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, email: true, name: true },
  });

  if (user?.role !== "admin") return null;
  return { session, user };
}
