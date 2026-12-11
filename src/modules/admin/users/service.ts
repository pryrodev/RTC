import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { StaffRole } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import {
  createOperatorSchema,
  operatorSearchSchema,
  updateOperatorSchema,
  type CreateOperatorInput,
  type OperatorSearch,
  type UpdateOperatorInput,
} from "@/modules/admin/users/schema";

const PAGE_SIZE = 10;

export async function listOperators(input: OperatorSearch) {
  const { search, status, page } = operatorSearchSchema.parse(input);
  const where = {
    staffProfile: {
      is: {
        role: StaffRole.BORDER_OPERATOR,
        ...(status === "all" ? {} : { active: status === "active" }),
      },
    },
    ...(search
      ? { OR: [{ name: { contains: search } }, { email: { contains: search } }] }
      : {}),
  };

  const [rows, total, borderPosts] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ staffProfile: { active: "desc" } }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        staffProfile: { select: { active: true, phone: true } },
        borderAssignments: {
          select: { active: true, borderPost: { select: { id: true, code: true, name: true, active: true } } },
          orderBy: { borderPost: { name: "asc" } },
        },
      },
    }),
    prisma.user.count({ where }),
    prisma.borderPost.findMany({
      where: { active: true },
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      active: row.staffProfile?.active ?? false,
      phone: row.staffProfile?.phone ?? null,
      createdAt: row.createdAt.toISOString(),
      assignments: row.borderAssignments.map((assignment) => ({
        ...assignment.borderPost,
        assigned: assignment.active,
      })),
    })),
    borderPosts,
    total,
    page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function createOperator(input: CreateOperatorInput, actorUserId: string) {
  const { name, email, phone, password, borderPostIds } = createOperatorSchema.parse(input);
  const passwordHash = await hashPassword(password);
  const userId = randomUUID();

  return prisma.$transaction(async (transaction) => {
    const borders = await transaction.borderPost.findMany({
      where: { id: { in: borderPostIds }, active: true },
      select: { id: true, code: true },
    });
    if (borders.length !== borderPostIds.length) {
      throw new Error("One or more selected border posts are unavailable.");
    }

    const user = await transaction.user.create({
      data: {
        id: userId,
        name,
        email,
        emailVerified: false,
        accounts: {
          create: {
            id: randomUUID(),
            accountId: userId,
            providerId: "credential",
            password: passwordHash,
          },
        },
        staffProfile: { create: { role: StaffRole.BORDER_OPERATOR, active: true, phone: phone || null } },
        borderAssignments: { create: borders.map(({ id }) => ({ borderPostId: id, active: true })) },
      },
      select: { id: true, name: true, email: true },
    });

    await transaction.auditLog.createMany({
      data: borders.map(({ id }) => ({
        actorUserId,
        borderPostId: id,
        action: "OPERATOR_CREATED",
        targetType: "USER",
        targetId: user.id,
        summary: "Created a border operator account and assignment.",
      })),
    });

    return { ...user, active: true, phone: phone || null, assignments: borders };
  });
}

export async function updateOperator(input: UpdateOperatorInput, actorUserId: string) {
  const data = updateOperatorSchema.parse(input);

  return prisma.$transaction(async (transaction) => {
    const user = await transaction.user.findFirst({
      where: { id: data.userId, staffProfile: { is: { role: StaffRole.BORDER_OPERATOR } } },
      select: {
        id: true,
        staffProfile: { select: { active: true, phone: true } },
        borderAssignments: { select: { borderPostId: true, active: true } },
      },
    });
    if (!user?.staffProfile) {
      const error = new Error("Operator account not found.") as Error & { code: string };
      error.code = "NOT_FOUND";
      throw error;
    }

    let changed = false;
    let affectedBorderIds = user.borderAssignments.filter((assignment) => assignment.active).map((assignment) => assignment.borderPostId);
    if (data.phone !== undefined && data.phone !== user.staffProfile.phone) {
      await transaction.staffProfile.update({ where: { userId: user.id }, data: { phone: data.phone || null } });
      await transaction.auditLog.create({
        data: {
          actorUserId,
          action: "OPERATOR_PHONE_UPDATED",
          targetType: "USER",
          targetId: user.id,
          summary: "Updated an operator contact phone number.",
        },
      });
      changed = true;
    }
    if (data.borderPostIds !== undefined) {
      const borders = await transaction.borderPost.findMany({
        where: { id: { in: data.borderPostIds }, active: true },
        select: { id: true },
      });
      if (borders.length !== data.borderPostIds.length) {
        const error = new Error("One or more selected border posts are unavailable.") as Error & { code: string };
        error.code = "INVALID_BORDER_ASSIGNMENT";
        throw error;
      }

      const desiredIds = new Set(data.borderPostIds);
      const existingById = new Map(user.borderAssignments.map((assignment) => [assignment.borderPostId, assignment.active]));
      const changedIds = new Set([
        ...user.borderAssignments.filter((assignment) => assignment.active && !desiredIds.has(assignment.borderPostId)).map((assignment) => assignment.borderPostId),
        ...data.borderPostIds.filter((id) => !existingById.get(id)),
      ]);

      if (changedIds.size > 0) {
        await transaction.borderAssignment.updateMany({
          where: { userId: user.id, active: true, borderPostId: { notIn: data.borderPostIds } },
          data: { active: false },
        });
        for (const borderPostId of data.borderPostIds) {
          await transaction.borderAssignment.upsert({
            where: { userId_borderPostId: { userId: user.id, borderPostId } },
            create: { userId: user.id, borderPostId, active: true },
            update: { active: true },
          });
        }
        await transaction.auditLog.createMany({
          data: Array.from(changedIds, (borderPostId) => ({
            actorUserId,
            borderPostId,
            action: desiredIds.has(borderPostId) ? "OPERATOR_BORDER_ASSIGNED" : "OPERATOR_BORDER_UNASSIGNED",
            targetType: "USER",
            targetId: user.id,
            summary: desiredIds.has(borderPostId) ? "Assigned an operator to a border post." : "Removed an operator border assignment.",
          })),
        });
        changed = true;
        affectedBorderIds = data.borderPostIds;
      }
    }

    if (data.active !== undefined && data.active !== user.staffProfile.active) {
      if (data.active) {
        const activeAssignment = await transaction.borderAssignment.findFirst({
          where: { userId: user.id, active: true, borderPost: { active: true } },
          select: { id: true },
        });
        if (!activeAssignment) {
          const error = new Error("Assign this operator to an active border post before activating the account.") as Error & { code: string };
          error.code = "NO_ACTIVE_ASSIGNMENT";
          throw error;
        }
      }
      await transaction.staffProfile.update({ where: { userId: user.id }, data: { active: data.active } });
      if (!data.active) await transaction.session.deleteMany({ where: { userId: user.id } });
      await transaction.auditLog.create({
        data: {
          actorUserId,
          action: data.active ? "OPERATOR_ACTIVATED" : "OPERATOR_DEACTIVATED",
          targetType: "USER",
          targetId: user.id,
          summary: data.active ? "Activated a border operator account." : "Deactivated a border operator account.",
        },
      });
      changed = true;
    }

    if (!changed) return { unchanged: true };
    const updated = await transaction.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        id: true, name: true, email: true, createdAt: true,
        staffProfile: { select: { active: true, phone: true } },
        borderAssignments: {
          where: { borderPostId: { in: affectedBorderIds } },
          select: { active: true, borderPost: { select: { id: true, code: true, name: true, active: true } } },
          orderBy: { borderPost: { name: "asc" } },
        },
      },
    });
    return {
      operator: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        active: updated.staffProfile?.active ?? false,
        phone: updated.staffProfile?.phone ?? null,
        createdAt: updated.createdAt.toISOString(),
        assignments: updated.borderAssignments.map((assignment) => ({ ...assignment.borderPost, assigned: assignment.active })),
      },
    };
  });
}
