import dotenv from "dotenv";

for (const path of [`.env.${process.env.NODE_ENV ?? "development"}.local`, ".env.local", `.env.${process.env.NODE_ENV ?? "development"}`, ".env"]) {
  dotenv.config({ path, quiet: true });
}

async function main() {
  const [{ prisma }, { decryptDriverRecord, fingerprintDriverDocument }] = await Promise.all([
    import("../src/lib/prisma"),
    import("../src/modules/operations/driver-record-security"),
  ]);
  let updated = 0;
  while (true) {
    const rows = await prisma.borderOperation.findMany({
      where: { driverRecordEncrypted: { not: null }, driverDocumentFingerprint: null },
      orderBy: { id: "asc" },
      take: 250,
      select: { id: true, driverRecordEncrypted: true },
    });
    if (rows.length === 0) break;
    for (let index = 0; index < rows.length; index += 25) {
      const batch = rows.slice(index, index + 25);
      const results = await Promise.all(batch.map(async (row) => {
        const record = decryptDriverRecord(row.driverRecordEncrypted, row.id);
        if (!record) return 0;
        const fingerprint = fingerprintDriverDocument(record);
        const result = await prisma.borderOperation.updateMany({
          where: { id: row.id, driverDocumentFingerprint: null },
          data: { driverDocumentFingerprint: fingerprint },
        });
        return result.count;
      }));
      updated += results.reduce((total, count) => total + count, 0);
    }
  }
  console.info(`Backfilled driver document fingerprints for ${updated} operation records.`);
  await prisma.$disconnect();
}

void main().catch((error: unknown) => {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  console.error("Driver fingerprint backfill failed.", { code: typeof code === "string" ? code : undefined });
  process.exitCode = 1;
});
