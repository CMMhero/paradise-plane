import type { QuarterId } from "@plaza/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CategoryBoards } from "./components/category-boards";
import { DivisionsList } from "./components/divisions-list";
import { PeopleList } from "./components/people-list";
import { SeasonPodium } from "./components/season-podium";
import { SeasonView } from "./components/season-view";
import { Card } from "../../components/ui/card";
import { LoadError } from "../../components/ui/load-state";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import {
  fetchDepartment,
  fetchDivisions,
  fetchMyDivision,
  fetchPeople,
  fetchSeason,
  fetchTrophies,
  seasonAt,
  seasonLabel,
} from "./api";
import { Skeleton } from "../../components/ui/skeleton";
import { fetchXpMe } from "../../lib/xp";

type Tab = "people" | "divisions" | "division" | "department" | "classes" | "more";

/** Tabs reach 44px on phones. */
const TAB = "max-sm:h-11";

const keep = { placeholderData: keepPreviousData } as const;

function Status({ pending, failed }: { pending: boolean; failed: boolean }) {
  if (failed)
    return (
      <Card>
        <LoadError>Could not load the board.</LoadError>
      </Card>
    );
  if (pending) return <Skeleton className="h-48 rounded-xl bg-layer-1" aria-label="Loading" />;
  return null;
}

/**
 * The Leaderboard: a hero with the viewed season's podium (live for the running season, final for
 * a closed one) and the season picker, then the boards as tabs. The picker drives every
 * season-based tab; "More boards" has its own periods.
 */
export function LeaderboardPage() {
  const [tab, setTab] = useState<Tab>("people");
  const [season, setSeason] = useState<QuarterId | null>(null);
  const [now] = useState(() => new Date());
  const today = seasonAt(now);
  const [department, setDepartment] = useState<string | null>(null);

  const trophies = useQuery({ queryKey: ["leaderboard", "trophies"], queryFn: () => fetchTrophies(), retry: false });
  const level = useQuery({ queryKey: ["xp", "me"], queryFn: fetchXpMe, retry: false }).data?.level;
  // The people and division boards feed the podium, so they load whatever tab is open.
  const people = useQuery({
    queryKey: ["leaderboard", "people", season],
    queryFn: () => fetchPeople(season),
    ...keep,
  });
  const divisions = useQuery({
    queryKey: ["leaderboard", "divisions", season],
    queryFn: () => fetchDivisions(season),
    ...keep,
  });
  const myDivision = useQuery({
    queryKey: ["leaderboard", "my-division", season],
    queryFn: () => fetchMyDivision(season),
    enabled: tab === "division",
    ...keep,
  });
  const dept = useQuery({
    queryKey: ["leaderboard", "department", season, department],
    queryFn: () => fetchDepartment(season, department),
    enabled: tab === "department",
    ...keep,
  });
  const classSeason = season ?? today;
  const classes = useQuery({
    queryKey: ["leaderboard", "season", classSeason],
    queryFn: () => fetchSeason(classSeason),
    enabled: tab === "classes",
    ...keep,
  });

  const topDivision = divisions.data?.entries.find((entry) => entry.rank === 1);

  return (
    <section className="flex min-w-0 flex-col gap-4">
      {people.data ? (
        <SeasonPodium
          season={people.data.season}
          people={people.data.entries}
          division={topDivision}
          trophies={trophies.data?.trophies ?? []}
          now={now}
          onSeason={setSeason}
        />
      ) : people.isError ? (
        <Card>
          <LoadError onRetry={() => void people.refetch()}>Could not load the season.</LoadError>
        </Card>
      ) : (
        <Skeleton className="h-80 rounded-xl bg-layer-1" aria-label="Loading" />
      )}

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <TabsList aria-label="Board">
          <TabsTrigger className={TAB} value="people">
            People
          </TabsTrigger>
          <TabsTrigger className={TAB} value="divisions">
            Divisions
          </TabsTrigger>
          <TabsTrigger className={TAB} value="division">
            My division
          </TabsTrigger>
          <TabsTrigger className={TAB} value="department">
            My department
          </TabsTrigger>
          <TabsTrigger className={TAB} value="classes">
            Classes
          </TabsTrigger>
          <TabsTrigger className={TAB} value="more">
            More boards
          </TabsTrigger>
        </TabsList>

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
              level={level}
            />
          )}
        </TabsContent>

        <TabsContent value="divisions">
          <Status pending={divisions.isPending} failed={divisions.isError} />
          {divisions.data && <DivisionsList entries={divisions.data.entries} empty="No divisions to show yet." />}
        </TabsContent>

        <TabsContent value="division">
          <Status pending={myDivision.isPending} failed={myDivision.isError} />
          {myDivision.data &&
            (myDivision.data.division ? (
              <PeopleList
                entries={myDivision.data.entries}
                me={myDivision.data.me}
                caption={`${myDivision.data.division.nama}, ${seasonLabel(myDivision.data.season.id)}`}
                empty="Nobody in this division yet."
                level={level}
              />
            ) : (
              <Card className="text-13 text-secondary">You are not in a division in Space yet.</Card>
            ))}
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
                    <SelectTrigger id="leaderboard-department" className="w-auto min-w-0">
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
                  level={level}
                />
              ) : (
                <Card className="text-13 text-secondary">No department in Space yet.</Card>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="classes">
          <Status pending={classes.isPending} failed={classes.isError} />
          {classes.data && <SeasonView board={classes.data} />}
        </TabsContent>

        <TabsContent value="more">
          <CategoryBoards />
        </TabsContent>
      </Tabs>
    </section>
  );
}
