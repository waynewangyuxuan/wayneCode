import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  deriveThreadForkTree,
  flattenThreadForkTree,
} from "@t3tools/client-runtime/state/thread-relationships";

import { readThreadShells } from "./state/entities";
import { useUiStateStore } from "./uiStateStore";

type Thread = Pick<EnvironmentThreadShell, "environmentId" | "lineage">;

/** Whether the thread's tree lists another thread beside it, among the threads loaded now. */
export function canShowSidebarForkTree(thread: Thread): boolean {
  const nodes = deriveThreadForkTree(
    readThreadShells().filter((candidate) => candidate.environmentId === thread.environmentId),
    thread.lineage.rootThreadId,
  );
  return flattenThreadForkTree(nodes).length > 1;
}

/** Lists the fork tree of `thread` in the sidebar until the route leaves the tree. */
export function showSidebarForkTree(thread: Thread): void {
  useUiStateStore.getState().setSidebarForkTree({
    environmentId: thread.environmentId,
    rootThreadId: thread.lineage.rootThreadId,
  });
}
