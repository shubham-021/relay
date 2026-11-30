import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getUserById, getUserPlayerSettings } from "@/lib/db";
import { deriveMcpApiKey } from "@/mcp/auth";
import { SettingsView } from "@/components/settings-view";

export default async function SettingsPage() {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  const user = getUserById(session.userId);
  if (!user) {
    redirect("/login");
  }

  const { playerProtocol, customTemplate } = getUserPlayerSettings(
    session.userId
  );
  const mcpApiKey = `${session.userId}:${deriveMcpApiKey(session.userId)}`;

  return (
    <SettingsView
      username={user.username}
      initialPlayerProtocol={playerProtocol}
      initialCustomTemplate={customTemplate}
      mcpApiKey={mcpApiKey}
    />
  );
}
