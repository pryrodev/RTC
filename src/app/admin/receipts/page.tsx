import { redirect } from "next/navigation";

export default function AdminReceiptsRedirect() {
  redirect("/admin/payments");
}
