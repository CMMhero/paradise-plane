import { useMutation, useQuery } from "@tanstack/react-query";
import { Briefcase, FilePlus2, Link2, Search, Users } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../components/ui/tabs";
import { safeHref } from "../../../lib/safe-href";
import {
  lobbyToolSections,
  useHostLobbyTools,
  type HostLobbyTools,
  type HostPriority,
  type HostWorkItem,
} from "../../../host-lobby-tools";
import { useNow } from "../../common/use-now";
import { boardFeed } from "./board-feed";
import { groupProjects, officeToday, titleProblem, wikiQuery } from "./board-format";
import { HostLink, QuickLinkList, WorkItemRow } from "./board-panels";

/**
 * The lobby's Work panel, opened from the Apps menu and the Monitor Office's work console: create
 * a work item, search the wiki, your quick links and your department's open work. Every section
 * runs on the host's lobby tools and hides when the host leaves its part out; the host's own APIs
 * decide what the person may see or create.
 */

export type ToolSection = "create" | "wiki" | "links" | "department";

const SECTIONS: { id: ToolSection; label: string; icon: typeof Search }[] = [
  { id: "create", label: "New item", icon: FilePlus2 },
  { id: "wiki", label: "Wiki", icon: Search },
  { id: "links", label: "Links", icon: Link2 },
  { id: "department", label: "Department", icon: Users },
];

const PRIORITIES: { id: HostPriority; label: string }[] = [
  { id: "none", label: "No priority" },
  { id: "urgent", label: "Urgent" },
  { id: "high", label: "High" },
  { id: "medium", label: "Medium" },
  { id: "low", label: "Low" },
];

const messageOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : "That didn't work. Try again in a moment.";

export function LobbyToolsPanel({ initial }: { initial?: ToolSection }) {
  const tools = useHostLobbyTools();
  const available = lobbyToolSections(tools);
  const shown = SECTIONS.filter((section) => available[section.id]);
  const [current, setCurrent] = useState<ToolSection | null>(initial ?? null);
  const active = shown.find((section) => section.id === current)?.id ?? shown[0]?.id ?? null;

  if (!tools || !active)
    return (
      <p className="p-6 text-center text-14 text-secondary">
        <Briefcase className="mx-auto mb-2 size-8 text-tertiary" aria-hidden />
        Work tools are not available here.
      </p>
    );

  return (
    <Tabs value={active} onValueChange={(value) => setCurrent(value as ToolSection)} className="gap-0">
      <div className="border-b px-3 py-2">
        <TabsList aria-label="Work tools">
          {shown.map((section) => (
            <TabsTrigger key={section.id} value={section.id} className="min-w-0 gap-1.5 px-2.5 text-13 sm:h-8">
              <section.icon className="size-4" aria-hidden />
              {section.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value={active} className="block p-4">
        {active === "create" && <CreateWorkItem tools={tools} />}
        {active === "wiki" && <WikiSearch tools={tools} />}
        {active === "links" && (
          <div className="flex flex-col gap-3">
            <QuickLinkList />
            {tools.links?.quickLinks && <HostLink href={tools.links.quickLinks}>Manage quick links</HostLink>}
          </div>
        )}
        {active === "department" && <DepartmentWork tools={tools} />}
      </TabsContent>
    </Tabs>
  );
}

function CreateWorkItem({ tools }: { tools: HostLobbyTools }) {
  const id = useId();
  const projects = useQuery({
    queryKey: ["lobby-tools", tools.account, "projects"],
    queryFn: () => tools.projects!(),
    staleTime: 5 * 60_000,
  });
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<HostPriority>("none");
  const [assigneeId, setAssigneeId] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [created, setCreated] = useState<HostWorkItem | null>(null);

  // The first project until they pick one, so a single-project person never has to.
  const chosen = projectId || (projects.data?.[0]?.id ?? "");

  const members = useQuery({
    queryKey: ["lobby-tools", tools.account, "members", chosen],
    queryFn: () => tools.members!(chosen),
    enabled: !!tools.members && !!chosen,
    staleTime: 5 * 60_000,
  });

  const create = useMutation({
    mutationFn: () =>
      tools.createWorkItem!({ projectId: chosen, title: title.trim(), priority, assigneeId: assigneeId || null }),
    onSuccess: (item) => {
      setCreated(item);
      setTitle("");
      setAssigneeId("");
      setPriority("none");
      boardFeed.refresh("myWork");
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = !chosen ? "Pick a project." : titleProblem(title);
    setProblem(wrong);
    if (wrong) return;
    setCreated(null);
    create.mutate();
  };

  if (projects.isPending) return <Skeleton className="h-48" />;
  if (projects.isError)
    return (
      <p className="text-13 text-secondary" role="alert">
        Couldn't load your projects.
      </p>
    );
  if (projects.data.length === 0)
    return <p className="text-13 text-secondary">You are not in any project you can add work items to.</p>;

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          value={title}
          maxLength={255}
          placeholder="What needs doing?"
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-project`}>Department / project</Label>
        <Select
          value={chosen}
          onValueChange={(value) => {
            setProjectId(value);
            setAssigneeId("");
          }}
        >
          <SelectTrigger id={`${id}-project`} className="w-full">
            <SelectValue placeholder="Pick a project" />
          </SelectTrigger>
          <SelectContent>
            {groupProjects(projects.data).map((group) => (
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
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-priority`}>Priority</Label>
          <Select value={priority} onValueChange={(value) => setPriority(value as HostPriority)}>
            <SelectTrigger id={`${id}-priority`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRIORITIES.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {tools.members && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-assignee`}>Assignee</Label>
            <Select
              value={assigneeId || SELECT_NONE}
              disabled={!members.data}
              onValueChange={(value) => setAssigneeId(value === SELECT_NONE ? "" : value)}
            >
              <SelectTrigger id={`${id}-assignee`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SELECT_NONE}>Nobody yet</SelectItem>
                {members.data?.map((person) => (
                  <SelectItem key={person.id} value={person.id}>
                    {person.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      {(problem || create.isError) && (
        <p className="text-13 text-danger-primary" role="alert">
          {problem ?? messageOf(create.error)}
        </p>
      )}
      {created && (
        <p className="text-13" role="status">
          Created <HostLink href={created.href}>{created.ref}</HostLink>
        </p>
      )}
      <Button type="submit" disabled={create.isPending}>
        {create.isPending ? "Creating…" : "Create work item"}
      </Button>
    </form>
  );
}

function WikiSearch({ tools }: { tools: HostLobbyTools }) {
  const id = useId();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  // Waits for a pause in typing, so every key press is not a request.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(wikiQuery(text)), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const results = useQuery({
    queryKey: ["lobby-tools", tools.account, "wiki", query],
    queryFn: () => tools.searchWiki!(query),
    staleTime: 60_000,
  });
  return (
    <div className="flex flex-col gap-3">
      <Label className="sr-only" htmlFor={`${id}-q`}>
        Search the wiki
      </Label>
      <Input
        id={`${id}-q`}
        type="search"
        placeholder="Search the wiki"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <h4 className="text-12 font-semibold text-secondary uppercase">{query ? "Results" : "Recently opened"}</h4>
      {results.isPending ? (
        <Skeleton className="h-24" />
      ) : results.isError ? (
        <p className="text-13 text-secondary" role="alert">
          Couldn't search the wiki right now.
        </p>
      ) : results.data.length === 0 ? (
        <p className="text-13 text-secondary">{query ? "Nothing matches." : "Nothing opened lately."}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {results.data.map((page) => (
            <li key={`${page.kind}-${page.id}`}>
              <a
                href={safeHref(page.href)}
                target="_blank"
                rel="noopener"
                className="flex flex-col rounded-lg bg-layer-1 px-3 py-2 hover:bg-layer-1-hover"
              >
                <span className="truncate text-14">
                  <span aria-hidden>{page.kind === "material" ? "📎 " : "📄 "}</span>
                  {page.title}
                </span>
                {page.trail && <span className="truncate text-12 text-tertiary">{page.trail}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
      {tools.links?.wiki && <HostLink href={tools.links.wiki}>Open the wiki</HostLink>}
    </div>
  );
}

function DepartmentWork({ tools }: { tools: HostLobbyTools }) {
  const today = officeToday(useNow(60_000));
  const work = useQuery({
    queryKey: ["lobby-tools", tools.account, "department"],
    queryFn: () => tools.departmentWork!(),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  if (work.isPending) return <Skeleton className="h-48" />;
  if (work.isError)
    return (
      <p className="text-13 text-secondary" role="alert">
        Couldn't load your department's work.
      </p>
    );
  const { department, items } = work.data;
  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-14 font-semibold">{department ?? "Your department"}</h4>
      {department === null && <p className="text-13 text-secondary">You are not placed in a department yet.</p>}
      {department !== null && items.length === 0 && <p className="text-13 text-secondary">Nothing open right now.</p>}
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <WorkItemRow key={item.id} item={item} today={today} />
        ))}
      </ul>
      {tools.links?.department && <HostLink href={tools.links.department}>See all</HostLink>}
    </div>
  );
}
