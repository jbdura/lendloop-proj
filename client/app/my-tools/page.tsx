import { MyTools } from "@/components/my-tools";
import { RequireUser } from "@/components/require-user";

export default function Page() {
  return (
    <RequireUser>
      <MyTools />
    </RequireUser>
  );
}
