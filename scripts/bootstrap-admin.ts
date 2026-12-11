import "dotenv/config";

import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { hashPassword } from "better-auth/crypto";
import { StaffRole } from "@/generated/postgresql/client";
import { getServerEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

function promptSecret(label: string) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Run this command from an interactive terminal so the password can be entered without echoing.");
  }

  stdout.write(label);
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise<string>((resolve, reject) => {
    let value = "";

    const finish = (error?: Error) => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };

    const onData = (chunk: Buffer) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") {
          finish(new Error("Bootstrap cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u007f" || character === "\b") {
          value = Array.from(value).slice(0, -1).join("");
          continue;
        }
        if (character >= " ") value += character;
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Run the initial bootstrap only in an isolated development environment. Use an approved production provisioning procedure.");
  }

  getServerEnv();
  const prompt = createInterface({ input: stdin, output: stdout });
  const name = (await prompt.question("Central administrator name: ")).trim();
  const email = (await prompt.question("Central administrator work email: ")).trim().toLowerCase();
  prompt.close();

  const emailResult = z.email().safeParse(email);
  if (!name || name.length > 160 || !emailResult.success) {
    throw new Error("Enter a name and a valid work email address.");
  }

  const password = await promptSecret("New password (minimum 12 characters): ");
  const confirmation = await promptSecret("Confirm password: ");
  if (password.length < 12 || password.length > 128 || password !== confirmation) {
    throw new Error("The passwords must match and contain between 12 and 128 characters.");
  }

  const existingAdminCount = await prisma.staffProfile.count({ where: { role: StaffRole.CENTRAL_ADMIN } });
  if (existingAdminCount > 0) {
    throw new Error("A central administrator already exists. Use the authorized staff provisioning workflow.");
  }

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) throw new Error("A user with that email already exists.");

  const userId = randomUUID();
  const passwordHash = await hashPassword(password);

  await prisma.user.create({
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
      staffProfile: {
        create: { role: StaffRole.CENTRAL_ADMIN, active: true },
      },
    },
  });

  console.info(`Central administrator account created for ${email}.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Admin bootstrap failed.");
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
