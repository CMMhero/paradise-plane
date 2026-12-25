import {
  GUIDE_PLACES,
  GUIDE_THINGS,
  LOBBY_FLOORS,
  LobbyPet,
  MASCOTS,
  objectById,
  objectLabel,
  roomById,
  floorOf,
  stepDone,
  type GuidePlace,
  type GuideThing,
  type LobbyQuests,
  type Quest,
} from "@plaza/contracts";
import { Check, ChevronRight, Footprints, MessageCircle, Navigation, Trophy } from "lucide-react";
import { LineIcon } from "./line-icon";
import { useState, type ReactNode } from "react";
import { Medal } from "../../components/achievements/medal";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { cn } from "../../lib/utils";
import type { JourneyTarget } from "./map-journey";
import type { BotFace } from "./mascot-art";
import { MascotPortrait } from "./mascot-portrait";
import { talkTo } from "./mascots";
import { PanelHeader } from "./panel-header";
import { useAnswerOffer, useQuests } from "./quests-api";
import { petName, PetPicture } from "./quest-pet";

export type GuidePage = "hello" | "tour" | "quests" | "secrets";

type Props = {
  page: GuidePage;
  onPage: (page: GuidePage) => void;
  onClose: () => void;
  closeTitle: string;
  compact: boolean;
  /** Walks there, across floors. */
  onGo: (target: JourneyTarget) => void;
  onOpen: (what: GuideThing["open"]) => void;
};

/** Where a place of the tour is, for the walk and its name. Null when its object is gone from the room. */
export function placeTarget(place: GuidePlace): JourneyTarget | null {
  const room = roomById(place.room);
  const object = objectById(room, place.object);
  return object && { room: room.id, at: object.stand, label: place.name ?? objectLabel(object) };
}

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});
const dayOf = (iso: string) => DAY.format(new Date(iso));

/**
 * Pipo's panel: he greets you and shows you round (a place at a time, with a walk to each), has a chat, and
 * keeps the quests and secrets. E on Pipo opens it, and Apps > Quests goes straight to the last two.
 */
export function GuidePanel({ page, onPage, onClose, closeTitle, compact, onGo, onOpen }: Props) {
  // It stays open beside the room on a wide screen: a tick comes soon after you tried something.
  const quests = useQuests(10_000);
  const listed = page === "quests" || page === "secrets";
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="guide-panel">
      <PanelHeader
        icon={listed ? <Trophy /> : <Footprints />}
        heading={listed ? "Quests" : page === "tour" ? "The tour" : MASCOTS.pipo.name}
        {...(page === "hello" ? {} : { onBack: () => onPage("hello") })}
        onClose={onClose}
        closeTitle={closeTitle}
        compact={compact}
      />
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-3">
        {page === "hello" ? (
          <Hello onPage={onPage} />
        ) : page === "tour" ? (
          <Tour used={quests.data?.used ?? []} onGo={onGo} onOpen={onOpen} />
        ) : (
          <Tabs value={page} onValueChange={(next) => onPage(next as GuidePage)}>
            <TabsList className="sm:w-full">
              <TabsTrigger value="quests" className="sm:flex-1">
                Quests
              </TabsTrigger>
              <TabsTrigger value="secrets" className="sm:flex-1">
                Secrets
              </TabsTrigger>
            </TabsList>
            <TabsContent value="quests">
              <Loaded query={quests}>
                {(data) => <QuestList quests={data.quests} onTour={() => onPage("tour")} />}
              </Loaded>
            </TabsContent>
            <TabsContent value="secrets">
              <Loaded query={quests}>{(data) => <Secrets secrets={data.secrets} />}</Loaded>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}

function Loaded({
  query,
  children,
}: {
  query: ReturnType<typeof useQuests>;
  children: (data: LobbyQuests) => ReactNode;
}) {
  if (query.data) return children(query.data);
  if (query.isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-13">
        <p>This did not load.</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-3">
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-32 rounded-xl" />
    </div>
  );
}

/** Pipo beside what he says. */
function Says({ face, text, children }: { face: BotFace; text: string; children?: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <MascotPortrait id="pipo" face={face} saying={text} />
      <div className="relative min-w-0 flex-1 rounded-2xl bg-layer-2 px-3.5 py-3">
        <span aria-hidden className="absolute top-7 -left-1.5 size-3 rotate-45 rounded-[2px] bg-layer-2" />
        <p className="text-14 leading-snug" aria-live="polite">
          {text}
        </p>
        {children}
      </div>
    </div>
  );
}

const GREETING = "Hi, I'm Pipo. I know every corner of this place. What would you like?";
const CHAT_FACES: readonly BotFace[] = ["happy", "eyes", "wink", "calm", "think", "wow", "shades"];

function Hello({ onPage }: { onPage: (page: GuidePage) => void }) {
  const [said, setSaid] = useState<{ text: string; face: BotFace; n: number }>({ text: GREETING, face: "happy", n: 0 });
  const answer = useAnswerOffer();
  const choice = "h-auto min-h-12 w-full justify-start gap-3 rounded-xl px-3.5 py-2.5 text-14 [&_svg]:size-5";
  return (
    <div className="flex flex-col gap-3">
      <Says face={said.face} text={said.text} />
      <div className="flex flex-col gap-2">
        <Button
          variant="outline"
          className={choice}
          onClick={() => {
            answer("yes");
            onPage("tour");
          }}
        >
          <Footprints aria-hidden /> Show me around
        </Button>
        <Button variant="outline" className={choice} onClick={() => onPage("quests")}>
          <Trophy aria-hidden /> Quests
        </Button>
        <Button
          variant="outline"
          className={choice}
          onClick={() =>
            setSaid(({ n }) => ({
              text: talkTo("pipo", Date.now()),
              face: CHAT_FACES[n % CHAT_FACES.length]!,
              n: n + 1,
            }))
          }
        >
          <MessageCircle aria-hidden /> {said.n === 0 ? "Just chat" : "Tell me more"}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function Tour({ used, onGo, onOpen }: { used: readonly string[]; onGo: Props["onGo"]; onOpen: Props["onOpen"] }) {
  const seen = new Set(used);
  const count = GUIDE_PLACES.filter((place) => seen.has(place.id)).length;
  const text =
    count === 0
      ? "Pick a place and I'll walk you there. Try it out and I'll tick it off."
      : count === GUIDE_PLACES.length
        ? "You have tried everything I know. Impressive!"
        : `You have tried ${count} so far. Where to next?`;
  return (
    <div className="flex flex-col gap-4">
      <Says face={count === GUIDE_PLACES.length ? "shades" : "wink"} text={text} />
      {LOBBY_FLOORS.map((floor) => (
        <Group key={floor.id} name={floor.name}>
          {GUIDE_PLACES.filter((place) => floorOf(place.room) === floor.id).map((place) => {
            const target = placeTarget(place);
            return target ? (
              <Row
                key={place.id}
                emoji={place.emoji}
                name={target.label}
                where={roomById(place.room).name}
                does={place.does}
                done={seen.has(place.id)}
                action={`Take me there: ${target.label}`}
                label="Take me there"
                icon={<Navigation aria-hidden />}
                onAct={() => onGo(target)}
              />
            ) : null;
          })}
        </Group>
      ))}
      <Group name="Anywhere">
        {GUIDE_THINGS.map((thing) => (
          <Row
            key={thing.id}
            emoji={thing.emoji}
            name={thing.name}
            does={thing.does}
            done={seen.has(thing.id)}
            action={`Open: ${thing.name}`}
            label="Open"
            icon={<ChevronRight aria-hidden />}
            onAct={() => onOpen(thing.open)}
          />
        ))}
      </Group>
    </div>
  );
}

function Group({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5" aria-label={name}>
      <h3 className="px-1 text-13 font-semibold">{name}</h3>
      <ul className="flex flex-col gap-1.5">{children}</ul>
    </section>
  );
}

function Row(row: {
  emoji: string;
  name: string;
  where?: string;
  does: string;
  done: boolean;
  /** The button's full name, for a screen reader. */
  action: string;
  label: string;
  icon: ReactNode;
  onAct: () => void;
}) {
  return (
    <li className="flex items-start gap-3 rounded-xl bg-layer-1 p-3">
      <span aria-hidden className="relative grid size-9 shrink-0 place-items-center rounded-lg bg-layer-2 text-18">
        <LineIcon emoji={row.emoji} className="size-4.5 text-secondary" />
        {row.done && (
          <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-success-primary text-white">
            <Check className="size-3" strokeWidth={3} />
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div>
          <p className="text-14 font-medium">
            {row.name}
            {row.done && <span className="sr-only">, tried</span>}
            {row.where && row.where !== row.name && (
              <span className="ml-1.5 text-12 font-regular text-secondary">{row.where}</span>
            )}
          </p>
          <p className="text-13 text-secondary">{row.does}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="self-start pointer-coarse:h-11"
          aria-label={row.action}
          onClick={row.onAct}
        >
          {row.icon} {row.label}
        </Button>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------------------------

function QuestList({ quests, onTour }: { quests: readonly Quest[]; onTour: () => void }) {
  return (
    <ul className="flex flex-col gap-3">
      {quests.map((quest) => (
        <li key={quest.pet ?? quest.hint} className="rounded-xl bg-layer-1 p-3" data-quest={quest.state}>
          <QuestCard quest={quest} onTour={onTour} />
        </li>
      ))}
    </ul>
  );
}

function QuestCard({ quest, onTour }: { quest: Quest; onTour: () => void }) {
  const pet = LobbyPet.safeParse(quest.pet).data ?? null;
  if (quest.state === "hidden")
    return (
      <div className="flex items-center gap-3">
        <Unknown />
        <div className="min-w-0">
          <h3 className="text-14 font-semibold">
            <span aria-hidden>???</span>
            <span className="sr-only">Hidden quest</span>
          </h3>
          <p className="text-13 text-secondary italic">{quest.hint}</p>
        </div>
      </div>
    );
  const done = quest.state === "done";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        {pet && <PetPicture pet={pet} dim={!done} />}
        <div className="min-w-0 flex-1">
          <h3 className="text-14 font-semibold">{quest.title}</h3>
          <p className="text-13 text-secondary">{quest.story}</p>
          {pet && (
            <p className={cn("mt-1 text-12 font-medium", done ? "text-success-primary" : "text-secondary")}>
              {done && quest.done_at
                ? `Done on ${dayOf(quest.done_at)}. ${petName(pet)} is yours.`
                : `Earns the pet ${petName(pet)}.`}
            </p>
          )}
        </div>
      </div>
      <ol className="flex flex-col gap-2.5">
        {quest.steps.map((step) => {
          const ok = stepDone(step);
          return (
            <li key={step.text} className="flex items-start gap-2.5">
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border",
                  ok ? "border-transparent bg-success-primary text-white" : "border-strong",
                )}
              >
                {ok && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 text-13">
                  <span className={cn(ok && "text-secondary")}>{step.text}</span>
                  <span className="shrink-0 text-12 text-secondary tabular-nums">
                    {step.have} of {step.need}
                    {ok && <span className="sr-only">, done</span>}
                  </span>
                </div>
                {step.need > 1 && !ok && (
                  <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-layer-3">
                    <span
                      className="block h-full rounded-full bg-accent-primary"
                      style={{ width: `${(step.have / step.need) * 100}%` }}
                    />
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {quest.pet === "pipo" && !done && (
        <Button variant="outline" size="sm" className="self-start pointer-coarse:h-11" onClick={onTour}>
          <Footprints aria-hidden /> Open the tour
        </Button>
      )}
    </div>
  );
}

const Unknown = () => (
  <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-xl bg-layer-3 text-24 font-semibold">
    ?
  </span>
);

function Secrets({ secrets }: { secrets: LobbyQuests["secrets"] }) {
  const found = secrets.filter((secret) => secret.found).length;
  // Yours first, the latest on top.
  const sorted = [...secrets].sort((a, b) => (b.found?.at ?? "").localeCompare(a.found?.at ?? ""));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-13 text-secondary" role="status">
        <span className="font-semibold text-primary">
          {found} of {secrets.length} found.
        </span>{" "}
        {found === secrets.length ? "Nothing gets past you." : "The rest only leave a hint."}
      </p>
      <ul className="grid grid-cols-2 gap-2">
        {sorted.map(({ hint, found: got }) => (
          <li key={hint} className="flex min-w-0 flex-col items-center gap-2 rounded-xl bg-layer-1 p-3 text-center">
            {got ? (
              <>
                <Medal code={got.code} tier={40} size={56} />
                <div>
                  <h3 className="text-13 font-semibold">{got.name}</h3>
                  <p className="text-12 text-secondary">{got.what}</p>
                </div>
                <p className="mt-auto text-12 text-secondary">
                  {dayOf(got.at)} · {got.people === 1 ? "only you so far" : `${got.people} people`}
                </p>
              </>
            ) : (
              <>
                <Medal secret locked size={56} className="brightness-50" />
                <div>
                  <h3 className="sr-only">Not found yet</h3>
                  <p className="text-12 text-secondary italic">{hint}</p>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
