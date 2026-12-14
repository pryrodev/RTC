import { prisma } from "@/lib/prisma";
import {
  borderPostSearchSchema,
  createBorderPostSchema,
  updateBorderPostSchema,
  generateBorderPostCode,
  type BorderPostSearch,
  type CreateBorderPostInput,
  type UpdateBorderPostInput,
} from "@/modules/borders/schema";

const PAGE_SIZE = 10;

export async function listBorderPosts(input: BorderPostSearch) {
  const { search, status, page } = borderPostSearchSchema.parse(input);
  const where = {
    ...(status === "all" ? {} : { active: status === "active" }),
    ...(search
      ? {
          OR: [
            { code: { contains: search.toUpperCase() } },
            { name: { contains: search } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.borderPost.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, code: true, name: true, active: true, createdAt: true },
    }),
    prisma.borderPost.count({ where }),
  ]);

  return {
    items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    total,
    page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function createBorderPost(input: CreateBorderPostInput, actorUserId: string) {
  const data = createBorderPostSchema.parse(input);
  return prisma.$transaction(async (transaction) => {
    const baseCode = generateBorderPostCode(data.name);
    let code = baseCode;
    let suffix = 2;
    while (await transaction.borderPost.findUnique({ where: { code }, select: { id: true } })) {
      const tail = `_${suffix++}`;
      code = `${baseCode.slice(0, 32 - tail.length)}${tail}`;
    }
    const borderPost = await transaction.borderPost.create({ data: { ...data, code } });
    await transaction.auditLog.create({
      data: {
        actorUserId,
        borderPostId: borderPost.id,
        action: "BORDER_POST_CREATED",
        targetType: "BORDER_POST",
        targetId: borderPost.id,
        summary: "Created a border post.",
      },
    });
    return { ...borderPost, createdAt: borderPost.createdAt.toISOString() };
  });
}

export async function updateBorderPost(input: UpdateBorderPostInput, actorUserId: string) {
  const data = updateBorderPostSchema.parse(input);
  return prisma.$transaction(async (transaction) => {
    const previous = await transaction.borderPost.findUnique({
      where: { id: data.id },
      select: { id: true, active: true, name: true },
    });
    if (!previous) {
      const error = new Error("Border post not found.") as Error & { code: string };
      error.code = "P2025";
      throw error;
    }

    const borderPost = await transaction.borderPost.update({
      where: { id: data.id },
      data: { name: data.name, active: data.active },
    });
    const action = data.active !== undefined && data.name === undefined
      ? data.active ? "BORDER_POST_ACTIVATED" : "BORDER_POST_DEACTIVATED"
      : data.name !== undefined && data.active === undefined
        ? "BORDER_POST_RENAMED"
        : "BORDER_POST_UPDATED";
    const summary = action === "BORDER_POST_RENAMED"
      ? "Updated a border post name."
      : action === "BORDER_POST_ACTIVATED"
        ? "Activated a border post."
        : action === "BORDER_POST_DEACTIVATED"
          ? "Deactivated a border post."
          : "Updated border post settings.";

    await transaction.auditLog.create({
      data: {
        actorUserId,
        borderPostId: borderPost.id,
        action,
        targetType: "BORDER_POST",
        targetId: borderPost.id,
        summary,
      },
    });

    return { ...borderPost, createdAt: borderPost.createdAt.toISOString() };
  });
}
