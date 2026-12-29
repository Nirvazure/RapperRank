import { prisma } from "@/lib/prisma";

export async function pickRandomRapperId(): Promise<string | null> {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "rapperank"."Rapper" ORDER BY RANDOM() LIMIT 1
  `;

  return rows[0]?.id ?? null;
}

export async function listAllRappers() {
  return prisma.rapper.findMany({
    orderBy: [{ overallScore: "desc" }, { name: "asc" }],
  });
}

export async function listTopRappers(limit: number) {
  return prisma.rapper.findMany({
    take: limit,
    orderBy: [{ overallScore: "desc" }, { name: "asc" }],
  });
}

export async function findRapperById(id: string) {
  return prisma.rapper.findUnique({
    where: { id },
  });
}
