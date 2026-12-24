import { redirect } from "next/navigation";

export default function FleetCmsRedirectPage() {
  redirect("/admin/cars");
}
