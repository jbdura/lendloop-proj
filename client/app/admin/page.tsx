import { AdminPanel } from "@/components/admin-panel";
import { RequireUser } from "@/components/require-user";

export default function Page() {
  return (
    <RequireUser adminOnly>
      <AdminPanel />
    </RequireUser>
  );
}
