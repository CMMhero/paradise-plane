import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Columns3, List, MoreHorizontal, RefreshCw } from "lucide-react";
import { useId, useState, type DragEvent } from "react";
import { Button } from "../../../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";
import { Label } from "../../../components/ui/label";
import {
  Select,
  SELECT_NONE,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import { Skeleton } from "../../../components/ui/skeleton";
import { Switch } from "../../../components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "../../../components/ui/toggle-group";
import type {
  HostBoardItem,
  HostBoardQuery,
  HostLobbyTools,
  HostPriority,
  HostWorkState,
} from "../../../host-lobby-tools";
import { cn } from "../../../lib/utils";
import { useNow } from "../../common/use-now";
import { boardFeed } from "./board-feed";
import { dueLabel, dueStatus, DUE_COLORS, groupProjects, officeToday, STATE_CHIP, STATE_LABEL } from "./board-format";
import { HostLink } from "./board-panels";
import {
  assigneeLabel,
  groupColumns,
  inColumn,
  messageOf,
  patched,
  PRIORITY_CHIP,
  PRIORITY_LABEL,
  stateColumns,
  targetState,
  withPriority,
  type BoardColumn,
} from "./work-board-format";

/**
 * The lobby's Work board: the person's work items in columns by state group (or, for one project,
 * by that project's own states), as a board or a list, filtered by project, "assigned to me",
 * priority and whether done work shows. Dragging a card to another column, or its "Move" menu
 * (keyboard and touch), changes its state through the host; the host's answer is what stays.
 * Opening a card shows the host's own work item view (`WorkItemDetail`) in the panel, or a simple
 * view with a state and priority picker for a host without one.
 */

const PRIORITIES: readonly HostPriority[] = ["urgent", "high", "medium", "low", "none"];

type Change = { state?: HostWorkState; priority?: HostPriority };
type Notice = { tone: "error" | "info"; text: string };

export function WorkBoard({ tools }: { tools: HostLobbyTools }) {
  const id = useId();
  const queries = useQueryClient();
  const today = officeToday(useNow(60_000));
  const [view, setView] = useState<"board" | "list">("board");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [mine, setMine] = useState(true);
  const [closed, setClosed] = useState(false);
  const [priority, setPriority] = useState<HostPriority | null>(null);
  const [byState, setByState] = useState(false);
  const [open, setOpen] = useState<HostBoardItem | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const query: HostBoardQuery = { projectId, mine, closed };
  const boardKey = ["lobby-tools", tools.account, "board", query] as const;
  const statesKey = (project: string) => ["lobby-tools", tools.account, "states", project] as const;
  const fetchStates = (project: string) =>
    queries.fetchQuery({ queryKey: statesKey(project), queryFn: () => tools.workStates!(project), staleTime: 300_000 });

  const items = useQuery({
    queryKey: boardKey,
    queryFn: () => tools.boardItems!(query),
    staleTime: 30_000,
    refetchInterval: 90_000,
  });
  const projects = useQuery({
    queryKey: ["lobby-tools", tools.account, "projects"],
    queryFn: () => tools.projects!(),
    enabled: !!tools.projects,
    staleTime: 300_000,
  });
  const columnsByState = byState && !!projectId && !!tools.workStates;
  const states = useQuery({
    queryKey: statesKey(projectId ?? ""),
    queryFn: () => tools.workStates!(projectId!),
    enabled: columnsByState,
    staleTime: 300_000,
  });

  const refreshAll = () => {
    void queries.invalidateQueries({ queryKey: ["lobby-tools", tools.account, "board"] });
    boardFeed.refresh("myWork");
  };

  const change = useMutation({
    mutationFn: ({ item, change }: { item: HostBoardItem; change: Change }) =>
      tools.updateWorkItem!(item, {
        ...(change.state ? { stateId: change.state.id } : {}),
        ...(change.priority ? { priority: change.priority } : {}),
      }),
    onMutate: async ({ item, change }) => {
      setNotice(null);
      await queries.cancelQueries({ queryKey: boardKey });
      const before = queries.getQueryData<readonly HostBoardItem[]>(boardKey);
      queries.setQueryData<readonly HostBoardItem[]>(boardKey, (list) =>
        list?.map((other) => (other.id === item.id ? patched(other, change) : other)),
      );
      return { before };
    },
    onError: (error, _vars, context) => {
      queries.setQueryData(boardKey, context?.before);
      setNotice({ tone: "error", text: messageOf(error) });
    },
    onSuccess: (result, { change }) => {
      queries.setQueryData<readonly HostBoardItem[]>(boardKey, (list) =>
        list?.map((other) => (other.id === result.id ? result : other)),
      );
      if (change.state && result.stateId !== change.state.id)
        setNotice({
          tone: "info",
          text: `${result.ref} stays in ${result.stateName ?? "its state"} for now. It may need an approval first.`,
        });
    },
    onSettled: refreshAll,
  });

  const canChange = (item: HostBoardItem) => item.editable && !!tools.updateWorkItem && !!tools.workStates;

  const moveTo = async (item: HostBoardItem, column: BoardColumn) => {
    if (!canChange(item) || inColumn(item, column)) return;
    try {
      const state = targetState(column, await fetchStates(item.projectId));
      if (!state) {
        setNotice({ tone: "error", text: `${item.ref}'s project has no ${column.label} state.` });
        return;
      }
      change.mutate({ item, change: { state } });
    } catch (error) {
      setNotice({ tone: "error", text: messageOf(error) });
    }
  };
  const setItemPriority = (item: HostBoardItem, next: HostPriority) => {
    if (canChange(item) && (item.priority ?? "none") !== next) change.mutate({ item, change: { priority: next } });
  };

  // The board's latest copy, so edits show; the one opened when a filter has since dropped it.
  const opened = open ? (items.data?.find((item) => item.id === open.id) ?? open) : null;
  if (opened)
    return (
      <ItemView
        tools={tools}
        item={opened}
        today={today}
        onBack={() => {
          setOpen(null);
          refreshAll();
        }}
        onChanged={refreshAll}
        states={tools.workStates ? () => fetchStates(opened.projectId) : null}
        onState={(state) => change.mutate({ item: opened, change: { state } })}
        onPriority={(next) => setItemPriority(opened, next)}
        canChange={canChange(opened)}
        busy={change.isPending}
      />
    );

  const shown = withPriority(items.data ?? [], priority);
  const columns =
    columnsByState && states.data ? stateColumns(shown, states.data, closed) : groupColumns(shown, closed);
  const cardProps = {
    today,
    columns,
    canChange,
    onOpen: setOpen,
    onMove: (item: HostBoardItem, column: BoardColumn) => void moveTo(item, column),
    onPriority: setItemPriority,
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
        {tools.projects && (
          <div className="flex min-w-40 flex-1 flex-col gap-1.5 @lg:max-w-64">
            <Label htmlFor={`${id}-project`}>Project</Label>
            <Select
              value={projectId ?? SELECT_NONE}
              onValueChange={(value) => {
                setProjectId(value === SELECT_NONE ? null : value);
                if (value === SELECT_NONE) setByState(false);
              }}
            >
              <SelectTrigger id={`${id}-project`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SELECT_NONE}>All projects</SelectItem>
                {groupProjects(projects.data ?? []).map((group) => (
                  <SelectGroup key={group.department ?? ""}>
                    {group.department && <SelectLabel>{group.department}</SelectLabel>}
                    {group.projects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.name} ({project.identifier})
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="flex min-w-32 flex-col gap-1.5">
          <Label htmlFor={`${id}-priority`}>Priority</Label>
          <Select
            value={priority ?? SELECT_NONE}
            onValueChange={(value) => setPriority(value === SELECT_NONE ? null : (value as HostPriority))}
          >
            <SelectTrigger id={`${id}-priority`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SELECT_NONE}>Any priority</SelectItem>
              {PRIORITIES.map((option) => (
                <SelectItem key={option} value={option}>
                  {PRIORITY_LABEL[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Label className="min-h-10 cursor-pointer items-center gap-2 font-regular">
          <Switch checked={mine} onCheckedChange={setMine} />
          <span className="text-13">Assigned to me</span>
        </Label>
        <Label className="min-h-10 cursor-pointer items-center gap-2 font-regular">
          <Switch checked={closed} onCheckedChange={setClosed} />
          <span className="text-13">Show done</span>
        </Label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board", icon: Columns3 },
            { value: "list", label: "List", icon: List },
          ]}
        />
        {projectId && tools.workStates && (
          <Segmented
            label="Columns"
            value={byState ? "states" : "groups"}
            onChange={(value) => setByState(value === "states")}
            options={[
              { value: "groups", label: "Status" },
              { value: "states", label: "Project states" },
            ]}
          />
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          aria-label="Refresh"
          disabled={items.isFetching}
          onClick={refreshAll}
        >
          <RefreshCw className={cn(items.isFetching && "animate-spin")} aria-hidden />
        </Button>
      </div>

      {notice && (
        <p
          className={cn(
            "rounded-lg px-3 py-2 text-13",
            notice.tone === "error" ? "bg-danger-primary/10 text-danger-primary" : "bg-layer-1 text-secondary",
          )}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      )}

      {items.isPending ? (
        <Skeleton className="h-64" />
      ) : items.isError ? (
        <p className="text-13 text-secondary" role="alert">
          Couldn't load the work items.
        </p>
      ) : shown.length === 0 ? (
        <p className="py-6 text-center text-13 text-secondary">
          {mine ? "Nothing here is assigned to you." : "No work items match."}
        </p>
      ) : view === "board" ? (
        <BoardColumns {...cardProps} />
      ) : (
        <ListSections {...cardProps} />
      )}

      {tools.links?.board && <HostLink href={tools.links.board}>Open the full board</HostLink>}
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string; icon?: typeof List }[];
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(next) => next && onChange(next as T)}
      className="flex w-fit max-w-full flex-wrap gap-0.5 rounded-lg bg-layer-transparent-hover p-0.5"
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="h-auto min-h-8 flex-none gap-1.5 rounded-md px-3 whitespace-nowrap text-secondary hover:bg-transparent hover:text-primary data-[state=on]:bg-layer-1 data-[state=on]:text-primary data-[state=on]:shadow-raised-100 data-[state=on]:hover:bg-layer-1 max-sm:h-auto"
        >
          {option.icon && <option.icon className="size-3.5" aria-hidden />}
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

type CardProps = {
  today: string;
  columns: readonly BoardColumn[];
  canChange: (item: HostBoardItem) => boolean;
  onOpen: (item: HostBoardItem) => void;
  onMove: (item: HostBoardItem, column: BoardColumn) => void;
  onPriority: (item: HostBoardItem, priority: HostPriority) => void;
};

function BoardColumns(props: CardProps) {
  const [dragging, setDragging] = useState<HostBoardItem | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const drop = (column: BoardColumn) => (event: DragEvent) => {
    event.preventDefault();
    setOver(null);
    if (dragging) props.onMove(dragging, column);
    setDragging(null);
  };
  return (
    <div
      className="-mx-3 flex snap-x snap-proximity scroll-px-3 gap-3 overflow-x-auto px-3 pb-2"
      role="list"
      aria-label="Board"
    >
      {props.columns.map((column) => (
        <section
          key={column.id}
          role="listitem"
          aria-label={`${column.label}, ${column.items.length}`}
          className={cn(
            "flex w-[min(17rem,86%)] shrink-0 snap-start flex-col gap-2 rounded-xl bg-layer-2/60 p-2 @3xl:w-auto @3xl:min-w-56 @3xl:flex-1",
            over === column.id && "ring-2 ring-accent-primary",
          )}
          onDragOver={(event) => {
            if (!dragging || inColumn(dragging, column)) return;
            event.preventDefault();
            setOver(column.id);
          }}
          onDragLeave={() => setOver((current) => (current === column.id ? null : current))}
          onDrop={drop(column)}
        >
          <ColumnHeading column={column} />
          <ul className="flex min-h-12 flex-col gap-2">
            {column.items.map((item) => (
              <Card
                key={item.id}
                item={item}
                column={column}
                {...props}
                onDragStart={() => setDragging(item)}
                onDragEnd={() => {
                  setDragging(null);
                  setOver(null);
                }}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ListSections(props: CardProps) {
  return (
    <div className="flex flex-col gap-4">
      {props.columns
        .filter((column) => column.items.length > 0)
        .map((column) => (
          <section
            key={column.id}
            aria-label={`${column.label}, ${column.items.length}`}
            className="flex flex-col gap-2"
          >
            <ColumnHeading column={column} />
            <ul className="grid gap-2 @2xl:grid-cols-2">
              {column.items.map((item) => (
                <Card key={item.id} item={item} column={column} {...props} />
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

function ColumnHeading({ column }: { column: BoardColumn }) {
  return (
    <h4 className="flex items-center gap-2 px-1 text-13 font-semibold">
      <span
        className={cn("size-2.5 shrink-0 rounded-full", !column.color && STATE_CHIP[column.group])}
        style={column.color ? { background: column.color } : undefined}
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate">{column.label}</span>
      <span className="text-12 font-regular text-tertiary">{column.items.length}</span>
    </h4>
  );
}

function Card({
  item,
  column,
  today,
  columns,
  canChange,
  onOpen,
  onMove,
  onPriority,
  onDragStart,
  onDragEnd,
}: CardProps & {
  item: HostBoardItem;
  column: BoardColumn;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}) {
  const movable = canChange(item);
  const due = dueStatus(item.targetDate, today);
  const people = assigneeLabel(item);
  return (
    <li
      className="flex items-start gap-0.5 rounded-lg bg-layer-1 shadow-raised-100"
      draggable={movable && !!onDragStart}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", item.ref);
        onDragStart?.();
      }}
      onDragEnd={onDragEnd}
    >
      <Button
        variant="ghost"
        className="h-auto min-w-0 flex-1 flex-col items-start gap-1 px-3 py-2 text-left font-regular whitespace-normal hover:bg-layer-1-hover max-sm:h-auto"
        onClick={() => onOpen(item)}
      >
        <span className="font-mono text-12 text-secondary">{item.ref}</span>
        <span className="line-clamp-3 w-full text-14 [overflow-wrap:anywhere]">{item.name}</span>
        <span className="flex flex-wrap items-center gap-1 text-12">
          {item.stateName && column.stateId === null && (
            <span className={cn("rounded-full px-2 py-0.5", item.stateGroup && STATE_CHIP[item.stateGroup])}>
              {item.stateName}
            </span>
          )}
          {item.priority && item.priority !== "none" && (
            <span className={cn("rounded-full px-2 py-0.5", PRIORITY_CHIP[item.priority])}>
              {PRIORITY_LABEL[item.priority]}
            </span>
          )}
          {item.targetDate && (
            <span className={cn("rounded-full px-2 py-0.5", DUE_COLORS[due].chip)}>
              {dueLabel(item.targetDate, today)}
            </span>
          )}
        </span>
        {(item.projectName || people) && (
          <span className="w-full truncate text-12 text-tertiary">
            {[item.projectName, people].filter(Boolean).join(" · ")}
          </span>
        )}
      </Button>
      {movable && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="m-1" aria-label={`Move or change ${item.ref}`}>
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" data-lobby-app>
            <DropdownMenuLabel>Move to</DropdownMenuLabel>
            {columns
              .filter((other) => other.id !== column.id)
              .map((other) => (
                <DropdownMenuItem key={other.id} onSelect={() => onMove(item, other)}>
                  {other.label}
                </DropdownMenuItem>
              ))}
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Priority</DropdownMenuLabel>
            {PRIORITIES.map((option) => (
              <DropdownMenuItem
                key={option}
                disabled={(item.priority ?? "none") === option}
                onSelect={() => onPriority(item, option)}
              >
                {PRIORITY_LABEL[option]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

/** One work item in the panel: the host's own view, or the simple one. */
function ItemView({
  tools,
  item,
  today,
  onBack,
  onChanged,
  states,
  onState,
  onPriority,
  canChange,
  busy,
}: {
  tools: HostLobbyTools;
  item: HostBoardItem;
  today: string;
  onBack: () => void;
  onChanged: () => void;
  states: (() => Promise<readonly HostWorkState[]>) | null;
  onState: (state: HostWorkState) => void;
  onPriority: (priority: HostPriority) => void;
  canChange: boolean;
  busy: boolean;
}) {
  const Detail = tools.WorkItemDetail;
  return (
    <article className="flex flex-col gap-3" aria-label={`${item.ref} ${item.name}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft aria-hidden /> Board
        </Button>
        <span className="font-mono text-12 text-secondary">{item.ref}</span>
        <HostLink href={item.href} className="ml-auto">
          {tools.hostName ? `Open in ${tools.hostName}` : "Open in a new tab"}
        </HostLink>
      </div>
      {Detail ? (
        <div className="min-w-0">
          <Detail item={item} onChanged={onChanged} onClose={onBack} />
        </div>
      ) : (
        <SimpleItem
          tools={tools}
          item={item}
          today={today}
          states={states}
          onState={onState}
          onPriority={onPriority}
          canChange={canChange}
          busy={busy}
        />
      )}
    </article>
  );
}

function SimpleItem({
  tools,
  item,
  today,
  states,
  onState,
  onPriority,
  canChange,
  busy,
}: {
  tools: HostLobbyTools;
  item: HostBoardItem;
  today: string;
  states: (() => Promise<readonly HostWorkState[]>) | null;
  onState: (state: HostWorkState) => void;
  onPriority: (priority: HostPriority) => void;
  canChange: boolean;
  busy: boolean;
}) {
  const id = useId();
  const list = useQuery({
    queryKey: ["lobby-tools", tools.account, "states", item.projectId],
    queryFn: () => states!(),
    enabled: !!states,
    staleTime: 300_000,
  });
  const people = assigneeLabel(item);
  return (
    <div className="flex flex-col gap-4">
      <h4 className="text-18 font-semibold break-words">{item.name}</h4>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-13">
        {item.projectName && (
          <>
            <dt className="text-secondary">Project</dt>
            <dd className="min-w-0 truncate">{item.projectName}</dd>
          </>
        )}
        <dt className="text-secondary">Assignees</dt>
        <dd className="min-w-0">{people || "Nobody yet"}</dd>
        <dt className="text-secondary">Due</dt>
        <dd>{item.targetDate ? dueLabel(item.targetDate, today) : "No date"}</dd>
      </dl>
      <div className="grid gap-3 @md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-state`}>State</Label>
          <Select
            value={item.stateId ?? undefined}
            disabled={!canChange || busy || !list.data}
            onValueChange={(value) => {
              const next = list.data?.find((state) => state.id === value);
              if (next) onState(next);
            }}
          >
            <SelectTrigger id={`${id}-state`} className="w-full">
              <SelectValue placeholder={item.stateName ?? (item.stateGroup ? STATE_LABEL[item.stateGroup] : "—")} />
            </SelectTrigger>
            <SelectContent>
              {list.data?.map((state) => (
                <SelectItem key={state.id} value={state.id}>
                  {state.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-priority`}>Priority</Label>
          <Select
            value={item.priority ?? "none"}
            disabled={!canChange || busy}
            onValueChange={(value) => onPriority(value as HostPriority)}
          >
            <SelectTrigger id={`${id}-priority`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRIORITIES.map((option) => (
                <SelectItem key={option} value={option}>
                  {PRIORITY_LABEL[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {!canChange && <p className="text-12 text-tertiary">You can look at this work item but not change it here.</p>}
    </div>
  );
}
