import {
  OrderDetail,
  OrderList,
  OrderText,
  Outstanding,
  PersonList,
  type LineInput,
  type OrderInput,
  type OrderListView,
  type OrderPatch,
  type ReopenInput,
} from "@plaza/contracts";
import { z } from "zod";
import { apiJson } from "../common/http";

const Nothing = z.undefined();
const base = (id: string) => `/pesan-bareng/${id}`;

export const fetchOrders = (view: OrderListView) => apiJson(OrderList, `/pesan-bareng?view=${view}`);
export const fetchOutstanding = () => apiJson(Outstanding, "/pesan-bareng/outstanding");
export const fetchPeople = (q: string) => apiJson(PersonList, `/pesan-bareng/people?q=${encodeURIComponent(q)}`);
export const fetchOrder = (id: string) => apiJson(OrderDetail, base(id));
export const fetchOrderText = (id: string) => apiJson(OrderText, `${base(id)}/text`);

export const createOrder = (input: OrderInput) =>
  apiJson(OrderDetail, "/pesan-bareng", { method: "POST", body: input });
export const patchOrder = (id: string, input: OrderPatch) =>
  apiJson(OrderDetail, base(id), { method: "PATCH", body: input });
export const joinOrder = (id: string) => apiJson(OrderDetail, `${base(id)}/join`, { method: "POST" });
export const leaveOrder = (id: string) => apiJson(Nothing, `${base(id)}/leave`, { method: "POST" });

export const addLine = (id: string, input: LineInput) =>
  apiJson(OrderDetail, `${base(id)}/lines`, { method: "POST", body: input });
export const updateLine = (id: string, lineId: string, input: LineInput) =>
  apiJson(OrderDetail, `${base(id)}/lines/${lineId}`, { method: "PUT", body: input });
export const removeLine = (id: string, lineId: string) =>
  apiJson(OrderDetail, `${base(id)}/lines/${lineId}`, { method: "DELETE" });

export const closeOrder = (id: string) => apiJson(OrderDetail, `${base(id)}/close`, { method: "POST" });
export const reopenOrder = (id: string, input: ReopenInput) =>
  apiJson(OrderDetail, `${base(id)}/reopen`, { method: "POST", body: input });
export const cancelOrder = (id: string) => apiJson(OrderDetail, `${base(id)}/cancel`, { method: "POST" });

export const markPaid = (id: string) => apiJson(OrderDetail, `${base(id)}/pay`, { method: "POST" });
export const unmarkPaid = (id: string) => apiJson(OrderDetail, `${base(id)}/pay`, { method: "DELETE" });
export const confirmPayment = (id: string, sub: string) =>
  apiJson(OrderDetail, `${base(id)}/payments/${encodeURIComponent(sub)}/confirm`, { method: "POST" });
export const undoConfirmation = (id: string, sub: string) =>
  apiJson(OrderDetail, `${base(id)}/payments/${encodeURIComponent(sub)}/confirm`, { method: "DELETE" });

/** Plain-English text for a contract error code (or a status without one). */
export function pesanBarengErrorText(code: string | null): string {
  switch (code) {
    case "read_only":
      return "You are viewing as someone else; this is read-only.";
    case "forbidden":
      return "You are not allowed to do that.";
    case "not_found":
      return "That order is gone.";
    case "bad_request":
      return "Something in the form is not valid. Check the fields and try again.";
    case "order_closed":
      return "This order is closed. No more changes to items.";
    case "not_closed":
      return "That only works once the order is closed.";
    case "not_joined":
      return "Join the order first.";
    case "inactive":
      return "That person is not an active member.";
    case "payee_invalid":
      return "Pick an active member as the payee.";
    case "cutoff_past":
      return "The cutoff has to be in the future.";
    case "cutoff_too_far":
      return "The cutoff can be at most 14 days ahead.";
    case "cutoff_not_later":
      return "The new cutoff has to be later than the current one.";
    case "too_many_lines":
      return "That is too many items. Remove one first.";
    case "opener_cannot_leave":
      return "You opened this order, so you cannot leave it. Cancel it instead.";
    case "payments_started":
      return "Someone already marked a payment, so the order cannot be reopened.";
    case "nothing_to_pay":
      return "You have nothing to pay on this order.";
    case "is_payee":
      return "You are the payee, so you owe nothing here.";
    case "already_confirmed":
      return "The payee already confirmed this payment.";
    default:
      return "Something went wrong. Try again.";
  }
}
