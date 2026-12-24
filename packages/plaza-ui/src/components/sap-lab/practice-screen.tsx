import type { SapScreenView } from "@plaza/contracts";
import { Button } from "../ui/button";
import "./practice-screen.css";

type Marks = { targets: readonly string[]; picked: string | null };

function Value({
  id,
  label,
  text,
  picked,
  marks,
  onPick,
}: {
  id: string;
  label: string;
  text: string;
  picked: boolean;
  marks: Marks | null;
  onPick: (id: string) => void;
}) {
  const body = (
    <>
      <small>{label}</small>
      <span>{text || <i>empty</i>}</span>
    </>
  );
  if (marks) {
    const mark = marks.targets.includes(id) ? "wrong-here" : marks.picked === id ? "missed" : undefined;
    return (
      <div className="sx-value" data-mark={mark}>
        {body}
        {mark && <span className="sr-only">{mark === "wrong-here" ? "The mistake is here" : "You picked this"}</span>}
      </div>
    );
  }
  return (
    <Button
      type="button"
      variant="ghost"
      className="sx-value"
      data-picked={picked}
      aria-pressed={picked}
      aria-label={`${label}: ${text || "empty"}`}
      onClick={() => onPick(id)}
    >
      {body}
    </Button>
  );
}

/**
 * An invented app screen with one mistake on it. Every value can be tapped; once answered, the
 * mistake is marked and a wrong pick with it. The buttons at the bottom are part of the picture.
 */
export function PracticeScreen({
  screen,
  picked,
  marks,
  onPick,
}: {
  screen: SapScreenView;
  picked: string | null;
  /** Set once answered. */
  marks: Marks | null;
  onPick: (id: string) => void;
}) {
  const value = (id: string, label: string, text: string) => (
    <Value id={id} label={label} text={text} picked={picked === id} marks={marks} onPick={onPick} />
  );
  return (
    <section className="sap-screen" aria-label={`Practice screen: ${screen.app}`}>
      <div className="sx-shell">
        <b>S/4HANA Cloud</b>
        <span className="sx-app">{screen.app}</span>
        <span className="sx-practice">Practice</span>
      </div>
      <div className="sx-head">
        <div>
          <h3>{screen.heading}</h3>
          <p>{screen.sub}</p>
        </div>
        {screen.status && <span className="sx-status">{screen.status}</span>}
      </div>
      <div className="sx-frame">
        <div className="sx-body">
          {screen.groups.map((group) => (
            <div key={group.title} className="sx-panel">
              <h4>{group.title}</h4>
              <div className="sx-fields">
                {group.fields.map((field) => (
                  <div key={field.id}>{value(field.id, field.label, field.value)}</div>
                ))}
              </div>
            </div>
          ))}
          {screen.table && (
            <div className="sx-panel">
              <h4>{screen.table.title}</h4>
              <table className="sx-table">
                <thead>
                  <tr>
                    {screen.table.columns.map((column) => (
                      <th key={column} scope="col">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {screen.table.rows.map((row) => (
                    <tr key={row[0]!.id}>
                      {row.map((cell, c) => (
                        <td key={cell.id}>{value(cell.id, screen.table!.columns[c]!, cell.text)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <div className="sx-foot" aria-hidden>
        <span>{screen.action}</span>
        <span>Cancel</span>
      </div>
    </section>
  );
}
