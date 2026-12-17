import "server-only";

import { StaffRole } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import type { AdminGlobalSearchResponse, AdminSearchResult } from "./types";

export async function searchAdminRecords(query: string): Promise<AdminGlobalSearchResponse> {
  const term = query.trim();
  const plateTerm = term.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (term.length < 2) return { vehicles: [], operations: [], payments: [], borders: [], staff: [], devices: [] };

  const [vehicles, operations, payments, borders, staff, devices] = await Promise.all([
    plateTerm.length >= 2 ? prisma.vehicle.findMany({
      where: { normalizedPlate: { contains: plateTerm } },
      orderBy: [{ normalizedPlate: "asc" }, { issuingCountry: "asc" }],
      take: 5,
      select: { id: true, normalizedPlate: true, issuingCountry: true, category: { select: { name: true } } },
    }) : Promise.resolve([]),
    prisma.borderOperation.findMany({
      where: {
        OR: [
          { reference: { contains: term.toUpperCase() } },
          ...(plateTerm.length >= 2 ? [{ vehicle: { normalizedPlate: { contains: plateTerm } } }] : []),
          { borderPost: { name: { contains: term } } },
          { operator: { name: { contains: term } } },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
      select: { id: true, reference: true, movementDirection: true, status: true, vehicle: { select: { normalizedPlate: true, issuingCountry: true } }, borderPost: { select: { name: true } } },
    }),
    prisma.paymentAttempt.findMany({
      where: {
        OR: [
          { internalReference: { contains: term } },
          { merchantReference: { contains: term } },
          { receipt: { is: { receiptNumber: { contains: term } } } },
          {
            assessment: {
              is: { operation: { is: { reference: { contains: term.toUpperCase() } } } },
            },
          },
          ...(plateTerm.length >= 2 ? [{
            assessment: {
              is: { operation: { is: { vehicle: { is: { normalizedPlate: { contains: plateTerm } } } } } },
            },
          }] : []),
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
      select: {
        id: true,
        internalReference: true,
        merchantReference: true,
        status: true,
        amount: true,
        currency: true,
        receipt: { select: { receiptNumber: true } },
        assessment: { select: { operation: { select: { reference: true, vehicle: { select: { normalizedPlate: true } } } } } },
      },
    }),
    prisma.borderPost.findMany({
      where: { OR: [{ name: { contains: term } }, { code: { contains: term.toUpperCase() } }] },
      orderBy: { name: "asc" },
      take: 5,
      select: { id: true, name: true, code: true, active: true },
    }),
    prisma.user.findMany({
      where: {
        staffProfile: { is: { role: StaffRole.BORDER_OPERATOR, active: true } },
        OR: [{ name: { contains: term } }, { email: { contains: term } }],
      },
      orderBy: { name: "asc" },
      take: 5,
      select: { id: true, name: true, email: true },
    }),
    prisma.device.findMany({
      where: {
        OR: [
          { label: { contains: term } },
          { serialNumber: { contains: term } },
          { manufacturer: { contains: term } },
          { model: { contains: term } },
          { borderPost: { name: { contains: term } } },
          { borderPost: { code: { contains: term.toUpperCase() } } },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { label: "asc" }],
      take: 5,
      select: { id: true, label: true, serialNumber: true, status: true, borderPost: { select: { name: true, code: true } } },
    }),
  ]);

  return {
    vehicles: vehicles.map((vehicle): AdminSearchResult => ({
      id: vehicle.id,
      title: `${vehicle.normalizedPlate} · ${vehicle.issuingCountry}`,
      detail: vehicle.category.name,
      href: `/admin/vehicles?search=${encodeURIComponent(vehicle.normalizedPlate)}`,
    })),
    operations: operations.map((operation): AdminSearchResult => ({
      id: operation.id,
      title: operation.reference,
      detail: `${operation.vehicle.normalizedPlate} · ${operation.borderPost.name} · ${operation.movementDirection} · ${operation.status.replaceAll("_", " ")}`,
      href: `/admin/operations/${operation.id}`,
    })),
    payments: payments.map((payment): AdminSearchResult => ({
      id: payment.id,
      title: payment.receipt?.receiptNumber ?? payment.internalReference,
      detail: `${payment.assessment.operation?.reference ?? "Operation unavailable"} · ${payment.assessment.operation?.vehicle.normalizedPlate ?? "Vehicle unavailable"} · ${payment.amount.toString()} ${payment.currency} · ${payment.status.replaceAll("_", " ")}`,
      href: `/admin/payments?paymentId=${encodeURIComponent(payment.id)}`,
    })),
    borders: borders.map((border): AdminSearchResult => ({
      id: border.id,
      title: border.name,
      detail: `${border.code}${border.active ? " · Active" : " · Inactive"}`,
      href: `/admin/borders?search=${encodeURIComponent(border.code)}`,
    })),
    staff: staff.map((operator): AdminSearchResult => ({
      id: operator.id,
      title: operator.name,
      detail: operator.email,
      href: `/admin/users?search=${encodeURIComponent(operator.email)}`,
    })),
    devices: devices.map((device): AdminSearchResult => ({
      id: device.id,
      title: device.label,
      detail: [device.serialNumber, device.borderPost?.name, device.status.replaceAll("_", " ")].filter(Boolean).join(" · "),
      href: `/admin/devices?search=${encodeURIComponent(device.serialNumber ?? device.label)}`,
    })),
  };
}
