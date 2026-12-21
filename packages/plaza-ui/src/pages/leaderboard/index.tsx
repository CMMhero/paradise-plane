import type { QuarterId } from "@plaza/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CategoryBoards } from "./components/category-boards";
import { DivisionsList } from "./components/divisions-list";
import { HiddenAccounts } from "./components/hidden-accounts";
import { PeopleList } from "./components/people-list";
import { SeasonView } from "./components/season-view";
import { SeasonPicker } from "./components/season-picker";
import { TrophiesCard } from "./components/trophies-card";
import { Card } from "../../components/ui/card";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import {
  fetchDepartment,
  fetchDivisions,
  fetchHidden,
  fetchPeople,
  fetchPodium,
  fetchSeason,
  fetchTrophies,
  hideAccount,
  seasonAt,
  seasonLabel,
} from "./api";
import { Skeleton } from "../../components/ui/skeleton";
import { fetchXpMe } from "../../lib/xp";

type Tab = "people" | "divisions" | "department" | "season" | "more";

const keep = { placeholderData: keepPreviousData } as const;

function Status({ pending, failed }: { pending: boolean; failed: boolean }) {
  if (failed) return <Card className="text-13 text-danger-primary">Could not load the board.</Card>;
  if (pending) return <Skeleton className="h-48 rounded-xl bg-layer-1" aria-label="Loading" />;
  return null;
}

export function LeaderboardPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("people");
  const [season, setSeason] = useState<QuarterId | null>(null);
  const [today] = useState(() => seasonAt(new Date()));
  const [department, setDepartment] = useState<string | null>(null);

  // Only admins can read the hidden list, so a 200 here is what tells the page the viewer is one.
  const hiddenList = useQuery({ queryKey: ["leaderboard", "hidden"], queryFn: fetchHidden, retry: false });
  const admin = hiddenList.isSuccess;
  const podium = useQuery({ queryKey: ["leaderboard", "podium"], queryFn: () => fetchPodium(), retry: false });
  const trophies = useQuery({ queryKey: ["leaderboard", "trophies"], queryFn: () => fetchTrophies(), retry: false });
  const level = useQuery({ queryKey: ["xp", "me"], queryFn: fetchXpMe, retry: false }).data?.level;
  const people = useQuery({
    queryKey: ["leaderboard", "people", season],
    queryFn: () => fetchPeople(season),
    // The season tab reads the bounds for the picker from this board.
    enabled: tab === "people" || tab === "season",
    ...keep,
  });
  const divisions = useQuery({
    queryKey: ["leaderboard", "divisions", season],
    queryFn: () => fetchDivisions(season),
    enabled: tab === "divisions",
    ...keep,
  });
  const dept = useQuery({
    queryKey: ["leaderboard", "department", season, department],
    queryFn: () => fetchDepartment(season, department),
    enabled: tab === "department",
    ...keep,
  });
  const classSeason = season ?? today;
  const seasonBoard = useQuery({
    queryKey: ["leaderboard", "season", classSeason],
    queryFn: () => fetchSeason(classSeason),
    enabled: tab === "season",
    ...keep,
  });
  const hide = useMutation({
    mutationFn: hideAccount,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["leaderboard"] }),
  });

  const info = tab === "more" ? undefined : { people, divisions, department: dept, season: people }[tab]?.data?.season;

  return (
    <section className="flex flex-col gap-4">
      {podium.data && <TrophiesCard podium={podium.data} mine={trophies.data?.trophies ?? []} />}

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList aria-label="Board">
            <TabsTrigger value="people">People</TabsTrigger>
            <TabsTrigger value="divisions">Divisions</TabsTrigger>
            <TabsTrigger value="department">My department</TabsTrigger>
            <TabsTrigger value="season">Season</TabsTrigger>
            <TabsTrigger value="more">More boards</TabsTrigger>
          </TabsList>
          {info && <SeasonPicker season={info} onChange={setSeason} />}
        </div>

        <TabsContent value="people">
          <Status pending={people.isPending} failed={people.isError} />
          {people.data && (
            <PeopleList
              entries={people.data.entries}
              me={people.data.me}
              caption={`People ranked by XP, ${seasonLabel(people.data.season.id)}`}
              empty={
                people.data.season.closed ? "Nobody earned XP that season." : "Nobody has earned XP yet this season."
              }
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
                  caption={`${dept.data.department.nama}, ${seasonLabel(dept.data.season.id)}`}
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

        <TabsContent value="more">
          <CategoryBoards />
        </TabsContent>
      </Tabs>

      {admin && <HiddenAccounts />}
    </section>
  );
}
