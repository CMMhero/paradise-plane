import { PACK_KINDS, PACK_SPECS, type Achievement, type PackKind } from "@plaza/contracts";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Slider } from "../../components/ui/slider";
import { Switch } from "../../components/ui/switch";
import { useCollectionSim } from "../../lib/collection-sim";
import { packTitle } from "./pack-face";

export const MAX_SIM_LEVEL = 30;
const NO_RANK = "none";
const RANKS = [NO_RANK, "1", "2", "3", "10"] as const;

/** The banner shown while the simulation is on. */
export function SimBanner() {
  const { store } = useCollectionSim();
  return (
    <div
      role="status"
      data-testid="sim-banner"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-warning-primary/15 px-4 py-2 text-14 font-medium"
    >
      <span>Simulation, nothing is saved</span>
      <Button size="sm" variant="outline" onClick={() => store.reset()}>
        Reset
      </Button>
    </div>
  );
}

/** Controls of the simulation: pretend level, cards, season rank and achievements; open a pack of any tier. */
export function SimPanel({
  realLevel,
  realCards,
  achievements,
  onOpenPack,
}: {
  realLevel: number;
  realCards: number;
  achievements: readonly Achievement[];
  onOpenPack: (kind: PackKind) => void;
}) {
  const sim = useCollectionSim();
  const { store } = sim;
  const [packKind, setPackKind] = useState<PackKind>("god");
  const level = sim.level ?? realLevel;
  const manual = sim.unlockAll;
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-layer-1 p-4" aria-label="Simulation" data-testid="sim-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-13 text-secondary">Unlimited preview of every Plaza thing. Only you see it.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={packKind} onValueChange={(value) => setPackKind(value as PackKind)}>
            <SelectTrigger className="w-56" aria-label="Pack tier to simulate" data-testid="sim-pack-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PACK_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {packTitle(kind)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => onOpenPack(packKind)}>Open a {PACK_SPECS[packKind].label} (simulated)</Button>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Switch
          id="sim-unlock-all"
          checked={sim.unlockAll}
          onCheckedChange={(checked) => store.update({ unlockAll: checked })}
        />
        <Label htmlFor="sim-unlock-all">Unlock everything</Label>
        <span className="text-12 text-secondary">
          Both card series (Series 2 too), covers, trophies, borders, name and card styles, backgrounds, lobby look and
          achievements.
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-3" aria-disabled={manual}>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sim-level">Level: {level}</Label>
          <Slider
            id="sim-level"
            aria-label="Simulated level"
            min={1}
            max={MAX_SIM_LEVEL}
            step={1}
            value={[Math.min(MAX_SIM_LEVEL, level)]}
            disabled={manual}
            onValueChange={([value]) => store.update({ level: value ?? realLevel })}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sim-cards">Cards owned</Label>
          <Input
            id="sim-cards"
            type="number"
            min={0}
            disabled={manual}
            value={sim.cardsOwned ?? realCards}
            onChange={(event) => store.update({ cardsOwned: Math.max(0, Number(event.target.value) || 0) })}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sim-rank">Season rank</Label>
          <Select
            value={sim.seasonRank === null ? NO_RANK : String(sim.seasonRank)}
            disabled={manual}
            onValueChange={(value) => store.update({ seasonRank: value === NO_RANK ? null : Number(value) })}
          >
            <SelectTrigger id="sim-rank">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANKS.map((rank) => (
                <SelectItem key={rank} value={rank}>
                  {rank === NO_RANK ? "None" : rank === "10" ? "Top 10" : `#${rank}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <fieldset className="flex flex-col gap-2" disabled={manual}>
        <legend className="mb-1 text-13 font-medium">Pretend achievements</legend>
        <div className="grid max-h-40 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {achievements.map((achievement) => {
            const id = `sim-ach-${achievement.code}`;
            const checked = sim.badges.includes(achievement.code);
            return (
              <div key={achievement.code} className="flex items-center gap-2 text-13">
                <Checkbox
                  id={id}
                  checked={checked}
                  onCheckedChange={(next) =>
                    store.update({
                      badges: next
                        ? [...sim.badges, achievement.code]
                        : sim.badges.filter((code) => code !== achievement.code),
                    })
                  }
                />
                <Label htmlFor={id} className="font-regular">
                  {achievement.hidden ? achievement.code : achievement.name}
                </Label>
              </div>
            );
          })}
        </div>
      </fieldset>
    </section>
  );
}
