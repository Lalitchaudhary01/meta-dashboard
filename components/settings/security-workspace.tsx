"use client";

import { ActiveSessions } from "@/components/settings/active-sessions";
import { LoginHistory } from "@/components/settings/login-history";
import { SecurityOverview } from "@/components/settings/security-overview";
import { SettingsLayout } from "@/components/settings/settings-layout";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";

export function SecurityWorkspace() {
  const { security, apiKeys, whatsappAccounts } = useCrmState();
  const { toast } = useToast();

  return (
    <SettingsLayout
      title="Security"
      description="Manage account security, sessions and access protection."
    >
      <SecurityOverview
        security={security}
        apiKeys={apiKeys}
        whatsappAccounts={whatsappAccounts}
      />

      <ActiveSessions
        sessions={security.sessions}
        onRevokeSession={(id) => {
          crmActions.revokeAccountSession(id);
          toast({
            title: "Demo session revoked",
            description:
              "Removed simulated device session and recorded event in Security Activity.",
            tone: "info",
          });
        }}
        onRevokeOtherSessions={() => {
          crmActions.revokeOtherAccountSessions();
          toast({
            title: "Other demo sessions revoked",
            description: "Cleared non-current simulated sessions.",
            tone: "info",
          });
        }}
      />

      <LoginHistory
        loginHistory={security.loginHistory}
        securityActivity={security.securityActivity}
      />
    </SettingsLayout>
  );
}

