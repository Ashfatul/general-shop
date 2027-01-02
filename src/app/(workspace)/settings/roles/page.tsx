import { redirect } from "next/navigation";

export default function ShopRolesPage() {
  redirect("/settings?tab=roles");
}
