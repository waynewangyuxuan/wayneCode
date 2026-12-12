import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  countThreadForks,
  deriveThreadForkTree,
  flattenThreadForkTree,
} from "@t3tools/client-runtime/state/thread-relationships";

import { readThreadShells } from "./state/entities";
import { useUiStateStore } from "./uiStateStore";

type Thread = Pick<EnvironmentThreadShell, "environmentId" | "lineage">;

/** How many threads were forked from each thread, forks of forks included, by thread key. */
export function countSidebarForks(
  threads: ReadonlyArray<EnvironmentThreadShell>,
): ReadonlyMap<string, number> {
  const trees = new Map<string, EnvironmentThreadShell[]>();
  for (const thread of threads) {
    const key = `${thread.environmentId}:${thread.lineage.rootThreadId}`;
    trees.set(key, [...(trees.get(key) ?? []), thread]);
  }
  const counts = new Map<string, number>();
  for (const members of trees.values()) {
    const first = members[0];
    if (first === undefined || members.length < 2) continue;
    const tree = deriveThreadForkTree(members, first.lineage.rootThreadId);
    for (const [thread, forks] of countThreadForks(tree)) {
      counts.set(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)), forks);
    }
  }
  return counts;
}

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
