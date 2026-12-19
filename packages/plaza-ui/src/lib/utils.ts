import { createCn } from "cn/config";

/**
 * Space's theme resets Tailwind's type scale and weight/shadow names (see theme/space-theme.css).
 * The merger has to know them, or `text-12` reads as a colour and `text-secondary` drops it.
 */
export const cn = createCn({
  extend: {
    theme: {
      text: ["10", "11", "12", "13", "14", "16", "18", "20", "24", "28", "32"],
      "font-weight": ["regular", "heavy"],
      shadow: ["raised-100", "raised-200", "overlay-100", "overlay-200"],
    },
  },
});
