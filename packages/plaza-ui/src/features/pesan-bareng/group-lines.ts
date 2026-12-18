import type { OrderDetail, OrderLine, OrderParticipant } from "@plaza/contracts";

export type ParticipantLines = { participant: OrderParticipant; lines: OrderLine[] };

/**
 * Each participant with their own lines, in the order they joined. The signed-in person comes first.
 * Lines whose owner is not a participant are dropped (the server removes them on leave).
 */
export function groupLines(
  order: Pick<OrderDetail, "participants" | "lines">,
  mySub: string | undefined,
): ParticipantLines[] {
  const grouped = order.participants.map((participant) => ({
    participant,
    lines: order.lines.filter((line) => line.sub === participant.sub),
  }));
  return [...grouped.filter((g) => g.participant.sub === mySub), ...grouped.filter((g) => g.participant.sub !== mySub)];
}
