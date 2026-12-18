import type { WeekId } from "@plaza/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Crown } from "lucide-react";
import { useState } from "react";
import { CrownsCard } from "./components/crowns-card";
import { DivisionsList } from "./components/divisions-list";
import { HiddenAccounts } from "./components/hidden-accounts";
import { PeopleList } from "./components/people-list";
import { SeasonView } from "./components/season-view";
import { WeekPicker } from "./components/week-picker";
import { Button } from "../../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import {
  fetchCrowns,
  fetchDepartment,
  fetchDivisions,
  fetchHidden,
  fetchPeople,
  fetchSeason,
  hideAccount,
  seasonLabel,
  shiftSeason,
  weekLabel,
} from "./api";

type Tab = "people" | "divisions" | "department" | "season";

const currentSeason = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" })
    .format(new Date())
    .slice(0, 7);

const keep = { placeholderData: keepPreviousData } as const;

function Status({ pending, failed }: { pending: boolean; failed: boolean }) {
  if (failed)
    return (
      <p className="rounded-xl border bg-layer-1 p-5 text-14 text-danger-primary">
        Could not load the board. Try again in a moment.
      </p>
    );
  if (pending) return <div className="h-48 animate-pulse rounded-xl border bg-layer-1" aria-label="Loading" />;
  return null;
}

export function LeaderboardPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("people");
  const [week, setWeek] = useState<WeekId | null>(null);
  const [department, setDepartment] = useState<string | null>(null);
  const [season, setSeason] = useState(currentSeason);

  // Only admins can read the hidden list, so a 200 here is what tells the page the viewer is one.
  const hiddenList = useQuery({ queryKey: ["leaderboard", "hidden"], queryFn: fetchHidden, retry: false });
  const admin = hiddenList.isSuccess;
  const crowns = useQuery({ queryKey: ["leaderboard", "crowns"], queryFn: fetchCrowns, retry: false });
  const people = useQuery({
    queryKey: ["leaderboard", "people", week],
    queryFn: () => fetchPeople(week),
    enabled: tab === "people",
    ...keep,
  });
  const divisions = useQuery({
    queryKey: ["leaderboard", "divisions", week],
    queryFn: () => fetchDivisions(week),
    enabled: tab === "divisions",
    ...keep,
  });
  const dept = useQuery({
    queryKey: ["leaderboard", "department", week, department],
    queryFn: () => fetchDepartment(week, department),
    enabled: tab === "department",
    ...keep,
  });
  const seasonBoard = useQuery({
    queryKey: ["leaderboard", "season", season],
    queryFn: () => fetchSeason(season),
    enabled: tab === "season",
    ...keep,
  });
  const hide = useMutation({
    mutationFn: hideAccount,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["leaderboard"] }),
  });

  const weekInfo = { people, divisions, department: dept }[tab as "people" | "divisions" | "department"]?.data?.week;

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <Crown className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Leaderboard</h1>
          <p className="text-secondary">
            XP counted from Monday 00:00 to Sunday 24:00, Jakarta time, then it resets. The top three people and the top
            division each week earn a crown badge. Badges are the only prize.
          </p>
        </div>
      </header>

      {crowns.data && <CrownsCard crowns={crowns.data} />}

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList aria-label="Board">
            <TabsTrigger value="people">People</TabsTrigger>
            <TabsTrigger value="divisions">Divisions</TabsTrigger>
            <TabsTrigger value="department">My department</TabsTrigger>
            <TabsTrigger value="season">Season</TabsTrigger>
          </TabsList>
          {tab === "season" ? (
            <div className="flex items-center gap-2">
              <Button
                size="icon"
                variant="outline"
                aria-label="Previous month"
                onClick={() => setSeason(shiftSeason(season, -1))}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <span className="min-w-32 text-center text-14 font-medium" aria-live="polite">
                {seasonLabel(season)}
              </span>
              <Button
                size="icon"
                variant="outline"
                aria-label="Next month"
                disabled={season >= currentSeason()}
                onClick={() => setSeason(shiftSeason(season, 1))}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
          ) : (
            weekInfo && <WeekPicker week={weekInfo} onChange={setWeek} />
          )}
        </div>

        <TabsContent value="people">
          <Status pending={people.isPending} failed={people.isError} />
          {people.data && (
            <PeopleList
              entries={people.data.entries}
              me={people.data.me}
              caption={`People ranked by XP, ${weekLabel(people.data.week.id)}`}
              empty={people.data.week.closed ? "Nobody earned XP that week." : "Nobody has earned XP yet this week."}
              onHide={admin ? hide.mutate : undefined}
            />
          )}
        </TabsContent>

        <TabsContent value="divisions">
          <Status pending={divisions.isPending} failed={divisions.isError} />
          {divisions.data && <DivisionsList entries={divisions.data.entries} empty="No divisions to show yet." />}
        </TabsContent>

        <TabsContent value="department">
          <Status pending={dept.isPending} failed={dept.isError} />
          {dept.data && (
            <>
              {dept.data.mine.length > 1 && (
                <label className="flex items-center gap-2 text-14">
                  <span className="text-secondary">Department</span>
                  <select
                    value={dept.data.department?.id ?? ""}
                    onChange={(event) => setDepartment(event.target.value)}
                    className="h-8 rounded-lg border bg-surface-1 px-2 text-14"
                  >
                    {dept.data.mine.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.nama}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {dept.data.department ? (
                <PeopleList
                  entries={dept.data.entries}
                  me={dept.data.me}
                  caption={`${dept.data.department.nama}, ${weekLabel(dept.data.week.id)}`}
                  empty="Nobody in this department yet."
                  onHide={admin ? hide.mutate : undefined}
                />
              ) : (
                <p className="rounded-xl border bg-layer-1 p-5 text-14 text-secondary">
                  You are not placed in a department in Space yet.
                </p>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="season">
          <Status pending={seasonBoard.isPending} failed={seasonBoard.isError} />
          {seasonBoard.data && <SeasonView board={seasonBoard.data} />}
        </TabsContent>
      </Tabs>

      {admin && <HiddenAccounts />}
    </section>
  );
}
