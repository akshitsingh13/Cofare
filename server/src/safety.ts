import { prisma } from "./prisma";

export async function getBlockedUserIds(userId: string): Promise<string[]> {
  const blocks = await prisma.block.findMany({
    where: {
      OR: [{ blockerId: userId }, { blockedId: userId }],
    },
    select: {
      blockerId: true,
      blockedId: true,
    },
  });

  const ids = new Set<string>();
  for (const block of blocks) {
    if (block.blockerId !== userId) ids.add(block.blockerId);
    if (block.blockedId !== userId) ids.add(block.blockedId);
  }
  return Array.from(ids);
}

export async function isBlockedBetween(
  userA: string,
  userB: string
): Promise<boolean> {
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA },
      ],
    },
    select: { id: true },
  });

  return Boolean(block);
}
