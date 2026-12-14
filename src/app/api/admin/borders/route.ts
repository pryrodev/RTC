import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { borderPostSearchSchema, createBorderPostSchema, updateBorderPostSchema } from "@/modules/borders/schema";
import { createBorderPost, listBorderPosts, updateBorderPost } from "@/modules/borders/service";
import { z } from "zod";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const url = new URL(request.url);
  const query = borderPostSearchSchema.safeParse({
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "all",
    page: url.searchParams.get("page") ?? "1",
  });
  if (!query.success) return Response.json({ error: "Invalid border post filters." }, { status: 400 });

  const result = await listBorderPosts(query.data);
  return Response.json(result);
}

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const input = createBorderPostSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: z.flattenError(input.error).formErrors[0] ?? "Check the border post details." }, { status: 400 });
  }

  try {
    const borderPost = await createBorderPost(input.data, access.actorUserId);
    return Response.json({ borderPost }, { status: 201 });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      return Response.json({ error: "A matching border code was created at the same time. Try creating the border post again." }, { status: 409 });
    }
    return Response.json({ error: "The border post could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const input = updateBorderPostSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: z.flattenError(input.error).formErrors[0] ?? "Check the border post details." }, { status: 400 });
  }

  try {
    const borderPost = await updateBorderPost(input.data, access.actorUserId);
    return Response.json({ borderPost });
  } catch (error) {
    if (hasPrismaCode(error, "P2025")) {
      return Response.json({ error: "That border post could not be found." }, { status: 404 });
    }
    return Response.json({ error: "The border post could not be updated." }, { status: 500 });
  }
}

function hasPrismaCode(error: unknown, code: string) {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
