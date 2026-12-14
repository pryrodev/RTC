import "dotenv/config";

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { getServerEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { provisionBorderOperator } from "@/modules/auth/provisioning";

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
          finish(new Error("Operator creation cancelled."));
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
    throw new Error("This development provisioning command is disabled in production.");
  }

  getServerEnv();
  const prompt = createInterface({ input: stdin, output: stdout });
  const name = (await prompt.question("Operator name: ")).trim();
  const email = (await prompt.question("Operator work email: ")).trim().toLowerCase();
  const borderCode = (await prompt.question("Assigned border code (for example, BORDER_A): ")).trim();
  const borderName = (await prompt.question("Border post name (used only if the code is new): ")).trim();
  const deviceLabel = (await prompt.question("Approved development device label: ")).trim();
  prompt.close();

  const password = await promptSecret("New password (minimum 12 characters): ");
  const confirmation = await promptSecret("Confirm password: ");
  if (password !== confirmation) throw new Error("The passwords do not match.");

  const operator = await provisionBorderOperator({
    name,
    email,
    password,
    borderCode,
    borderName,
    deviceLabel,
  });

  console.info(`Operator account created for ${operator.email}.`);
  console.info(`Assigned border: ${operator.borderName} (${operator.borderCode}).`);
  console.info("Six-digit device activation code (shown once; keep it private):");
  console.info(operator.deviceCredential);
  console.info("The operator signs in at /login, then enters this code on the device activation screen.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Operator creation failed.");
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
