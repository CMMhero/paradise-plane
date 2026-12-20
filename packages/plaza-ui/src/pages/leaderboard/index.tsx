import type { WeekId } from "@plaza/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { CrownsCard } from "./components/crowns-card";
import { DivisionsList } from "./components/divisions-list";
import { HiddenAccounts } from "./components/hidden-accounts";
import { PeopleList } from "./components/people-list";
import { SeasonView } from "./components/season-view";
import { WeekPicker } from "./components/week-picker";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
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
import { Skeleton } from "../../components/ui/skeleton";
import { fetchXpMe } from "../../lib/xp";

type Tab = "people" | "divisions" | "department" | "season";

const currentSeason = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" })
    .format(new Date())
    .slice(0, 7);

const keep = { placeholderData: keepPreviousData } as const;

function Status({ pending, failed }: { pending: boolean; failed: boolean }) {
  if (failed) return <Card className="text-13 text-danger-primary">Could not load the board.</Card>;
  if (pending) return <Skeleton className="h-48 rounded-xl bg-layer-1" aria-label="Loading" />;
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
  const level = useQuery({ queryKey: ["xp", "me"], queryFn: fetchXpMe, retry: false }).data?.level;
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
    <section className="flex flex-col gap-4">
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
            <div className="flex items-center gap-2 self-start">
              <Button
                size="icon"
                variant="outline"
                aria-label="Previous month"
                onClick={() => setSeason(shiftSeason(season, -1))}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <span className="min-w-32 text-center text-13 font-medium" aria-live="polite">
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
              level={level}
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
                <div className="flex items-center gap-2 text-13">
                  <Label htmlFor="leaderboard-department" className="text-13 font-regular text-secondary">
                    Department
                  </Label>
                  <Select value={dept.data.department?.id ?? ""} onValueChange={(value) => setDepartment(value)}>
                    <SelectTrigger id="leaderboard-department" size="sm" className="w-auto">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {dept.data.mine.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.nama}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {dept.data.department ? (
                <PeopleList
                  entries={dept.data.entries}
                  me={dept.data.me}
                  caption={`${dept.data.department.nama}, ${weekLabel(dept.data.week.id)}`}
                  empty="Nobody in this department yet."
                  onHide={admin ? hide.mutate : undefined}
                  level={level}
                />
              ) : (
                <Card className="text-13 text-secondary">No department in Space yet.</Card>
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
