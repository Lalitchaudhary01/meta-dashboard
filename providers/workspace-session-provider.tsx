"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";

import { hydrateCrmStoreFromServer, type CrmStoreState } from "@/lib/crm-store";

export interface WorkspaceSessionInfo {
  isDatabaseBacked: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    roleName: string;
    initials: string;
  } | null;
  organizationId: string | null;
  organizationName: string | null;
  permissions: string[];
}

const WorkspaceSessionContext = createContext<WorkspaceSessionInfo>({
  isDatabaseBacked: false,
  user: null,
  organizationId: null,
  organizationName: null,
  permissions: [],
});

interface WorkspaceSessionProviderProps {
  session: WorkspaceSessionInfo;
  serverState?: CrmStoreState;
  children: ReactNode;
}

export function WorkspaceSessionProvider({
  session,
  serverState,
  children,
}: WorkspaceSessionProviderProps) {
  useEffect(() => {
    if (session.isDatabaseBacked && serverState) {
      hydrateCrmStoreFromServer(serverState, true);
    } else {
      hydrateCrmStoreFromServer(null, false);
    }
  }, [session.isDatabaseBacked, serverState]);

  return (
    <WorkspaceSessionContext.Provider value={session}>
      {children}
    </WorkspaceSessionContext.Provider>
  );
}

export function useWorkspaceSession(): WorkspaceSessionInfo {
  return useContext(WorkspaceSessionContext);
}

