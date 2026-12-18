import { NotificationFeed, type MarkRead } from "@plaza/contracts";
import { z } from "zod";
import { apiJson } from "../common/http";

export const fetchNotifications = () => apiJson(NotificationFeed, "/notifications");
export const markRead = (body: MarkRead) => apiJson(z.undefined(), "/notifications/read", { method: "POST", body });
