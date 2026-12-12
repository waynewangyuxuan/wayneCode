import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  groupDifferences,
  type GroupDifferences,
} from "@t3tools/client-runtime/state/thread-groups";
import {
  deriveThreadForkTree,
  flattenThreadForkTree,
  type ThreadForkTreeNode,
} from "@t3tools/client-runtime/state/thread-relationships";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { T } from "gt-react";
import { ArrowLeftIcon, GitForkIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { threadFamilies } from "../../state/threads";
import { useUiStateStore, type SidebarForkTree as ForkTreeChoice } from "../../uiStateStore";

type Thread = EnvironmentThreadShell;

const FORK_TREE_ROW_ID = "fork-tree";

/** What a fork tree row takes from a thread group's outline, since it draws as a group's row. */
export interface SidebarForkTreeOutline {
  readonly id: string;
  /** The forks of one source, which share a connector line. */
  readonly members: readonly Thread[];
  readonly differences: GroupDifferences;
  readonly active: boolean;
  readonly sharedWakeAt: null;
}

interface ForkTree {
  readonly nodes: ReadonlyArray<ThreadForkTreeNode<Thread>>;
  readonly count: number;
  readonly differences: GroupDifferences | null;
}

/**
 * The fork tree the sidebar lists in place of every thread, or null. Opening a thread outside the
 * tree returns to every thread.
 */
export function useSidebarForkTree(input: {
  readonly threads: ReadonlyArray<Thread>;
  readonly routeThreadRef: ScopedThreadRef | null;
  readonly routeKey: string | null;
  /** The logical project of each `environmentId:projectId`. */
  readonly projects: ReadonlyMap<string, string>;
}): ForkTree | null {
  const { threads, routeThreadRef, routeKey } = input;
  const choice = useUiStateStore((store) => store.sidebarForkTree);
  // The route the choice was made on or last held on, and whether a later route left the tree.
  const [seen, setSeen] = useState<{
    readonly choice: ForkTreeChoice;
    readonly routeKey: string | null;
    readonly left: boolean;
  } | null>(null);
  if (choice !== (seen?.choice ?? null)) {
    setSeen(choice === null ? null : { choice, routeKey, left: false });
  } else if (seen !== null && !seen.left && seen.routeKey !== routeKey) {
    const routeThread =
      routeThreadRef === null
        ? undefined
        : threads.find(
            (thread) =>
              thread.environmentId === routeThreadRef.environmentId &&
              thread.id === routeThreadRef.threadId,
          );
    if (
      routeThread?.environmentId === seen.choice.environmentId &&
      routeThread.lineage.rootThreadId === seen.choice.rootThreadId
    ) {
      setSeen({ ...seen, routeKey });
    } else if (routeThreadRef === null || routeThread !== undefined) {
      // A route whose thread has not loaded waits: a new fork opens before its row arrives.
      setSeen({ ...seen, left: true });
    }
  }
  const shown = choice !== null && seen?.choice === choice && !seen.left ? choice : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- holds the listed tree's family in the thread family registry, since the shell leaves older settled forks out
  useEffect(() => {
    if (shown === null) return;
    return threadFamilies.mount(appAtomRegistry, shown.environmentId, shown.rootThreadId);
  }, [shown]);
  if (shown === null) return null;
  const nodes = deriveThreadForkTree(
    threads.filter((thread) => thread.environmentId === shown.environmentId),
    shown.rootThreadId,
  );
  const members = flattenThreadForkTree(nodes);
  return {
    nodes,
    count: members.length,
    differences:
      members.length === 0
        ? null
        : groupDifferences(members, (thread) => {
            const key = `${thread.environmentId}:${thread.projectId}`;
            return input.projects.get(key) ?? key;
          }),
  };
}

function SidebarForkTreeRows(props: {
  nodes: ReadonlyArray<ThreadForkTreeNode<Thread>>;
  differences: GroupDifferences;
  renderRow: (thread: Thread, outline: SidebarForkTreeOutline) => ReactNode;
}) {
  const outline: SidebarForkTreeOutline = {
    id: FORK_TREE_ROW_ID,
    members: props.nodes.map((node) => node.thread),
    differences: props.differences,
    active: false,
    sharedWakeAt: null,
  };
  return props.nodes.flatMap((node, index) => [
    props.renderRow(node.thread, outline),
    node.forks.length === 0 ? null : (
      <li key={`forks:${node.thread.id}`} className="relative list-none ps-5">
        {index === props.nodes.length - 1 ? null : (
          // Carries the source's connector line past its forks to the next row at its depth.
          <span
            aria-hidden
            className="pointer-events-none absolute start-3 -top-px bottom-0 w-px bg-sidebar-foreground opacity-20"
          />
        )}
        <ul role="presentation" className="flex flex-col gap-px">
          <SidebarForkTreeRows
            nodes={node.forks}
            differences={props.differences}
            renderRow={props.renderRow}
          />
        </ul>
      </li>
    ),
  ]);
}

/** A thread and its forks as nested rows, under a heading that returns to every thread. */
export function SidebarForkTree(props: {
  tree: ForkTree;
  renderRow: (thread: Thread, outline: SidebarForkTreeOutline) => ReactNode;
}) {
  return (
    <>
      <li className="flex h-9 shrink-0 list-none items-center pt-1">
        <button
          type="button"
          data-sidebar-row={FORK_TREE_ROW_ID}
          data-testid="sidebar-fork-tree-leave"
          onClick={() => useUiStateStore.getState().setSidebarForkTree(null)}
          className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-1.5 text-left text-sm font-medium text-sidebar-foreground outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <ArrowLeftIcon className="size-4 shrink-0 text-icon-muted" />
          <span className="min-w-0 flex-1 truncate">
            <T>All threads</T>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-normal text-secondary-label tabular-nums">
            <GitForkIcon aria-hidden className="size-3" />
            {props.tree.count}
          </span>
        </button>
      </li>
      {props.tree.differences === null ? null : (
        <SidebarForkTreeRows
          nodes={props.tree.nodes}
          differences={props.tree.differences}
          renderRow={props.renderRow}
        />
      )}
    </>
  );
}
