import React, { createContext, useContext } from 'react';
import { craftSdk, type CraftSdkClient } from './client.ts';

const CraftSdkContext = createContext<CraftSdkClient>(craftSdk);

export function CraftSdkProvider({
  client = craftSdk,
  children,
}: {
  client?: CraftSdkClient;
  children: React.ReactNode;
}) {
  return React.createElement(CraftSdkContext.Provider, { value: client }, children);
}

export function useCraftSdk(): CraftSdkClient {
  return useContext(CraftSdkContext);
}
