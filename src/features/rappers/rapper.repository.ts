import { prisma } from "@/lib/prisma";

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
