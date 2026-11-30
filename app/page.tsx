import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Sidebar } from "@/components/sidebar";
import { FileBrowser } from "@/components/file-browser";

import { getAccountsByUserId, getUserById, getUserPlayerSettings } from "@/lib/db";

export default async function HomePage() {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  const user = getUserById(session.userId);
  if (!user) {
    redirect("/login");
  }

  const accounts = getAccountsByUserId(session.userId);
  const { playerProtocol, customTemplate } = getUserPlayerSettings(session.userId);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar username={user.username} />
      <main className="flex-1 overflow-hidden flex flex-col">
        <FileBrowser
          userId={session.userId}
          playerProtocol={playerProtocol}
          customTemplate={customTemplate}
          hasAccounts={accounts.length > 0}
          accounts={accounts}
        />
      </main>

    </div>
  );
}
