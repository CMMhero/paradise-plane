import {
  FORM_NAME,
  gradeOf,
  MATERIALS,
  odText,
  PIPE_SIZES,
  SIZES,
  STD_MAX,
  STEEL_NAME,
  WALLS,
  wallOf,
  XS_MAX,
  type ProductForm,
  type SteelFamily,
} from "@plaza/contracts";
import { BookOpen } from "lucide-react";
import { useState } from "react";
import { useBackLayer } from "../../features/lobby/use-back-closes";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { TableScroll } from "../ui/table-scroll";

const SCHEDULES = ["sch40", "sch80", "sch160", "sch10s", "sch40s", "sch80s"] as const satisfies (keyof typeof WALLS)[];
const FORMS = Object.keys(FORM_NAME) as ProductForm[];
const SHORT: readonly (readonly [string, string])[] = [
  ["150#, CL150, 150 lb", "Class 150"],
  ["3M, 6M", "Class 3000, Class 6000"],
  ["STD", `The wall of SCH 40, up to NPS ${STD_MAX}`],
  ["XS", `The wall of SCH 80, up to NPS ${XS_MAX}`],
  ["CS, SS, LTCS", "Carbon, stainless, low-temperature carbon steel"],
  ["316", "A stainless steel. 316L has less carbon"],
  ["WN, SO, BL", "Weld neck, slip-on, blind flange"],
  ["RF, FF, RTJ", "Raised face, flat face, ring type joint"],
  ["BW, SW, NPT or THD, PE", "Butt weld, socket weld, threaded, plain end"],
  ["NRV, BFV", "Check valve, butterfly valve"],
  ["LR 90, ell", "Long-radius 90° elbow, elbow"],
];
const cell = "py-1 pr-3 whitespace-nowrap";

function Card() {
  return (
    <div className="flex flex-col gap-4 text-13">
      <section className="flex flex-col gap-1.5">
        <h3 className="font-semibold">Pipe sizes, in millimeters</h3>
        <TableScroll label="Pipe sizes">
          <table className="w-full text-left text-12 tabular-nums">
            <thead className="text-secondary">
              <tr>
                {["NPS", "DN", "OD", ...SCHEDULES.map((key) => key.slice(3).toUpperCase())].map((name) => (
                  <th key={name} className={`${cell} font-medium`}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SIZES.map((size) => (
                <tr key={size} className="border-t border-subtle">
                  <th className={`${cell} font-semibold`}>{size}</th>
                  <td className={cell}>{PIPE_SIZES[size].dn}</td>
                  <td className={cell}>{odText(size)}</td>
                  {SCHEDULES.map((key) => (
                    <td key={key} className={cell}>
                      {wallOf(size, key)?.toFixed(2) ?? "-"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className="text-12 text-secondary">OD is the outside diameter. 40 to 80S are walls by schedule.</p>
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="font-semibold">Steel, by what the part is</h3>
        <TableScroll label="Steel grades">
          <table className="w-full text-left text-12">
            <thead className="text-secondary">
              <tr>
                <th className={`${cell} font-medium`}>Part</th>
                {(Object.keys(STEEL_NAME) as SteelFamily[]).map((family) => (
                  <th key={family} className={`${cell} font-medium first-letter:uppercase`}>
                    {family === "low-temp" ? "low-temperature" : family}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FORMS.map((form) => (
                <tr key={form} className="border-t border-subtle">
                  <th className={`${cell} font-medium`}>{FORM_NAME[form]}</th>
                  {(Object.keys(STEEL_NAME) as SteelFamily[]).map((family) => (
                    <td key={family} className={`${cell} font-semibold`}>
                      {MATERIALS[gradeOf(family, form)].label}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="font-semibold">Short names</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {SHORT.map(([name, meaning]) => (
            <div key={name} className="contents">
              <dt className="font-semibold">{name}</dt>
              <dd className="text-secondary">{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

/** The tables behind the game. Opening it the first time costs one slip, which the button says. */
export function LookupCard({ used, free, onOpen }: { used: boolean; free: boolean; onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  useBackLayer(open, () => setOpen(false));
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="min-h-10"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          if (!used && !free) onOpen();
        }}
      >
        <BookOpen aria-hidden />
        Lookup card
        {!used && !free && <span className="font-regular text-secondary">costs 1 slip</span>}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl" onKeyDown={(event) => event.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>Lookup card</DialogTitle>
            <DialogDescription>Open it as often as you like today.</DialogDescription>
          </DialogHeader>
          <Card />
        </DialogContent>
      </Dialog>
    </>
  );
}
