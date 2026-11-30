import { LoansView } from "@/components/loans-view";
import { RequireUser } from "@/components/require-user";

export default function Page() {
  return (
    <RequireUser>
      <LoansView />
    </RequireUser>
  );
}
